// Validates a YouTube link and appends it to catalogue.json.
// Runs only inside GitHub Actions. Reads input from the event payload, never from the shell.
import fs from "node:fs";

const CATALOGUE = "catalogue.json";
const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
const owner = event.repository.owner.login;

function out(key, value) {
  const delim = "EOF_" + Math.random().toString(36).slice(2);
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}<<${delim}\n${value}\n${delim}\n`);
}
function finish(status, message) {
  out("status", status);
  out("message", message);
  console.log(status + ": " + message);
  process.exit(0);
}

export function parseYouTube(raw) {
  const s = String(raw || "").trim();
  if (/^[\w-]{11}$/.test(s)) return { id: s, t: 0 };
  let u;
  try { u = new URL(s); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\.|^music\./, "");
  let id = null;
  if (host === "youtu.be") id = u.pathname.slice(1, 12);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v");
    if (!id) { const m = u.pathname.match(/\/(embed|live|shorts|v)\/([\w-]{11})/); if (m) id = m[2]; }
  } else return null;
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const t = u.searchParams.get("t") || u.searchParams.get("start") || "0";
  let secs = 0;
  if (/^\d+s?$/.test(t)) secs = parseInt(t, 10);
  else { const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/); if (m) secs = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); }
  return { id, t: secs };
}

export function parseIssueForm(body) {
  const fields = {};
  const parts = String(body || "").split(/^###\s+/m).slice(1);
  for (const p of parts) {
    const nl = p.indexOf("\n");
    const key = p.slice(0, nl).trim().toLowerCase();
    const val = p.slice(nl + 1).trim();
    fields[key] = val === "_No response_" ? "" : val;
  }
  return { url: fields["youtube link"], programme: fields["programme"], start: fields["start at (seconds)"] };
}

async function oembed(id) {
  const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id));
  if (r.status === 200) return { ok: true, data: await r.json() };
  if (r.status === 401 || r.status === 403) return { ok: false, why: "the owner has disabled embedding, or the video is private" };
  if (r.status === 404 || r.status === 400) return { ok: false, why: "the video does not exist or has been removed" };
  return { ok: false, why: "YouTube returned HTTP " + r.status + "; try again later" };
}

async function main() {
  let input;
  if (event.issue) {
    // Owner-only: issues from anyone else are ignored without a reply.
    if (event.issue.user.login !== owner) finish("ignored", "Issue not opened by the repository owner.");
    if (!/^Add mix/i.test(event.issue.title)) finish("ignored", "Not an add-mix issue.");
    input = parseIssueForm(event.issue.body);
  } else if (event.inputs) {
    if (process.env.GITHUB_ACTOR !== owner) finish("ignored", "Run not started by the repository owner.");
    input = event.inputs;
  } else finish("ignored", "Unsupported trigger.");

  const parsed = parseYouTube(input.url);
  if (!parsed) finish("rejected", "That is not a recognisable YouTube video link.");

  const cat = JSON.parse(fs.readFileSync(CATALOGUE, "utf8"));
  const programme = String(input.programme || "").trim().toLowerCase();
  if (!cat.programmes[programme]) finish("rejected", `Unknown programme "${programme}". Use one of: ${Object.keys(cat.programmes).join(", ")}.`);

  const entries = cat.programmes[programme].entries;
  const dup = entries.find((e) => e.id === parsed.id);
  if (dup) finish("duplicate", `Already in ${cat.programmes[programme].name}: "${dup.title}". Nothing changed.`);

  const check = await oembed(parsed.id);
  if (!check.ok) finish("rejected", `Not added: ${check.why}.`);

  const startField = String(input.start || "").trim();
  const start = /^\d+$/.test(startField) ? parseInt(startField, 10) : parsed.t;
  const entry = { id: parsed.id, kind: "mix", title: check.data.title || "", channel: check.data.author_name || "", start };
  entries.push(entry);
  fs.writeFileSync(CATALOGUE, JSON.stringify(cat, null, 2) + "\n");
  out("title", entry.title);
  finish("added", `Added "${entry.title}" (${entry.channel}) to ${cat.programmes[programme].name}. It will be on the stream within about a minute.`);
}

if (process.argv[1] && process.argv[1].endsWith("add-mix.mjs")) main().catch((e) => finish("error", "Unexpected error: " + e.message));
