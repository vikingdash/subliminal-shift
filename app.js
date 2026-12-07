(() => {
  "use strict";

  const ERRORS = {
    2: "invalid video id",
    5: "player error",
    100: "removed or private",
    101: "embedding disabled by owner",
    150: "embedding disabled by owner",
    153: "embedding blocked"
  };
  const NOTES = {
    continuous: "Continuous playback of archived mixes. Not a live broadcast.",
    friday: "Friday Night Sessions. A curated programme played on demand. Not a live broadcast."
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    enter: $("enter"), title: $("title"), source: $("source"), channel: $("channel"),
    notice: $("notice"), badge: $("badge"), note: $("mode-note"), next: $("next"),
    tabs: [...document.querySelectorAll("[data-programme]")]
  };

  let catalogue = null;
  let programme = defaultProgramme();
  let index = 0;
  let player = null;
  let ready = false;
  let entered = false;
  let failures = 0;
  let watchdog = null;
  let lastKey = null;

  // The station always starts on Continuous; the clock decides what plays.
  function defaultProgramme() { return "continuous"; }

  // Friday Night Sessions takes the 20:00 to midnight slot every Friday, listener's local time.
  function isFridayNight() {
    const d = new Date();
    return d.getDay() === 5 && d.getHours() >= 20;
  }

  // Continuous follows the clock: the programme whose hours contain the listener's local hour.
  function activeKey() {
    if (!catalogue) return programme;
    if (programme !== "continuous") return programme;
    if (isFridayNight() && catalogue.programmes.friday && catalogue.programmes.friday.entries.length) return "friday";
    const h = new Date().getHours();
    const hit = Object.keys(catalogue.programmes).find((k) => {
      const r = catalogue.programmes[k].hours;
      return r && (r[0] <= r[1] ? h >= r[0] && h < r[1] : h >= r[0] || h < r[1]);
    });
    return hit || (catalogue.programmes.continuous ? "continuous" : Object.keys(catalogue.programmes)[0]);
  }

  // Join a block partway through its journey, in proportion to the time elapsed, rather than always at track one.
  function joinIndex(key) {
    const p = catalogue.programmes[key], n = entries().length;
    if (!p.hours || !n) return 0;  // Friday and other unscheduled programmes start at their first mix
    const d = new Date(), span = ((p.hours[1] - p.hours[0] + 24) % 24 || 24) * 60;
    const into = ((d.getHours() - p.hours[0] + 24) % 24) * 60 + d.getMinutes();
    return Math.min(n - 1, Math.floor(into / span * n));
  }

  function entries() {
    const p = catalogue && catalogue.programmes[activeKey()];
    return p && Array.isArray(p.entries) ? p.entries.filter((e) => e && /^[\w-]{11}$/.test(e.id)) : [];
  }

  function current() { return entries()[index]; }

  function render() {
    const e = current();
    el.tabs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.programme === programme)));
    el.note.textContent = note();
    el.next.hidden = entries().length < 2;
    if (!e) {
      el.title.textContent = "No mixes in this programme yet.";
      el.source.removeAttribute("href");
      el.channel.textContent = "";
      return;
    }
    el.title.textContent = e.title || "Untitled mix";
    el.source.href = "https://www.youtube.com/watch?v=" + e.id + (e.start ? "&t=" + e.start + "s" : "");
    el.source.textContent = "YouTube";
    el.channel.textContent = e.channel ? "· uploaded by " + e.channel : "";
    setLive(false);
  }

  function setLive(isLive) {
    el.badge.textContent = isLive ? "Live" : "On demand";
    el.badge.classList.toggle("live", isLive);
    if (isLive) el.note.textContent = "Live broadcast, streamed by the original channel.";
    else el.note.textContent = note();
  }

  function note() {
    if (programme !== "continuous") return NOTES[programme] || NOTES.continuous;
    const p = catalogue && catalogue.programmes[activeKey()];
    if (p && p.hours) return p.name + ". Continuous playback, not a live broadcast.";
    if (activeKey() === "friday") return NOTES.friday;
    return NOTES.continuous;
  }

  function load(play) {
    const e = current();
    render();
    if (!e || !ready) return;
    const args = { videoId: e.id, startSeconds: Number(e.start) || 0 };
    if (play) player.loadVideoById(args); else player.cueVideoById(args);
    armWatchdog();
  }

  function advance(reason) {
    const list = entries();
    if (!list.length) return;
    if (reason) {
      failures += 1;
      if (failures >= list.length) {
        el.notice.textContent = "Every mix in this programme is currently unavailable for embedding.";
        clearTimeout(watchdog);
        return;
      }
    }
    const key = activeKey();
    if (key !== lastKey) { lastKey = key; index = 0; }
    else index = (index + 1) % entries().length;
    load(entered);
  }

  // Skip a video that never starts (blocked region, silent embed failure).
  function armWatchdog() {
    clearTimeout(watchdog);
    if (!entered) return;
    watchdog = setTimeout(() => {
      const s = player.getPlayerState ? player.getPlayerState() : -1;
      if (s === -1 || s === 5) {
        el.notice.textContent = "Skipped a mix that would not start.";
        advance("stalled");
      }
    }, 120000);
  }

  // Some phones refuse playback started by script; the player's own play button always works.
  function tapHint() {
    setTimeout(() => {
      if (!player || !player.getPlayerState) return;
      const s = player.getPlayerState();
      if ((s === -1 || s === 5 || s === 2) && !el.notice.textContent) el.notice.textContent = "If nothing is playing, tap the player once.";
    }, 6000);
  }

  function onReady() {
    ready = true;
    // A listener who pressed Enter before the player finished loading should hear music, not a cued track.
    load(entered);
    if (entered) tapHint();
  }

  function onStateChange(ev) {
    const S = YT.PlayerState;
    if (ev.data === S.PLAYING) {
      // A tap on YouTube's own play button (the reliable start on phones) counts as entering.
      if (!entered) { entered = true; el.enter.hidden = true; }
      clearTimeout(watchdog);
      failures = 0;
      if (/tap the player|Tap play/.test(el.notice.textContent)) el.notice.textContent = "";
      const data = player.getVideoData ? player.getVideoData() : {};
      setLive(Boolean(data && data.isLive));
    } else if (ev.data === S.ENDED) {
      advance();
    }
  }

  function onError(ev) {
    const e = current();
    const why = ERRORS[ev.data] || "unavailable";
    el.notice.textContent = "Skipped " + (e && e.title ? "“" + e.title + "”" : "a mix") + " (" + why + ").";
    setTimeout(() => advance(why), 1500);
  }

  function enter() {
    entered = true;
    el.enter.hidden = true;
    if (!ready) return;
    const s = player.getPlayerState();
    if (s === 5 || s === -1 || s === 2) player.playVideo(); else load(true);
    armWatchdog();
    tapHint();
  }

  function switchTo(name) {
    if (name === programme || (name !== "continuous" && !catalogue.programmes[name])) return;
    programme = name;
    lastKey = activeKey();
    index = name === "continuous" ? joinIndex(lastKey) : 0;
    failures = 0;
    el.notice.textContent = "";
    load(entered);
  }

  function loadApi() {
    window.onYouTubeIframeAPIReady = () => {
      // The player starts empty. Handing it a dead video here stops it ever reporting ready,
      // so the first recording is loaded in onReady, where a dead one is skipped like any other.
      player = new YT.Player("player", {
        width: "100%",
        height: "100%",
        playerVars: { controls: 1, playsinline: 1, rel: 0, autoplay: 0 },
        events: { onReady, onStateChange, onError }
      });
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { el.notice.textContent = "YouTube could not be reached. Check your connection or content blocker."; };
    document.head.appendChild(s);
  }

  // Read-only state for testing and diagnostics.
  window.SubliminalShift = Object.freeze({
    state: () => ({ programme, block: activeKey(), index, entered, failures, id: current() && current().id, playerState: player && player.getPlayerState ? player.getPlayerState() : null })
  });

  // Phones often refuse playback started by the page, so there the first tap goes to YouTube's own play button.
  if (window.matchMedia && matchMedia("(hover: none) and (pointer: coarse)").matches) {
    el.enter.hidden = true;
    el.notice.textContent = "Tap play to start listening.";
  }

  el.enter.addEventListener("click", enter);
  el.next.addEventListener("click", () => { failures = 0; advance(); });
  el.tabs.forEach((b) => b.addEventListener("click", () => switchTo(b.dataset.programme)));

  fetch("catalogue.json", { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      catalogue = data;
      if (programme !== "continuous" && !catalogue.programmes[programme]) programme = "continuous";
      lastKey = activeKey();
      index = programme === "continuous" ? joinIndex(lastKey) : 0;
      render();
      loadApi();
    })
    .catch(() => { el.title.textContent = "The catalogue could not be loaded."; });
})();
