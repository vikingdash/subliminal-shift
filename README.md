# Subliminal Shift

A static listening room for underground electronic music, 1990s to 2012. It plays a curated catalogue of YouTube mixes through the official YouTube IFrame Player, advances automatically, and loops when the catalogue ends. Nothing is downloaded or rehosted; YouTube's player, controls, branding and ads stay visible.

## Adding a mix

1. Open `/add.html` on the live site, paste a YouTube link and press Check embed. If it plays, copy the entry.
2. Open `catalogue.json` on GitHub (the page links to it), click the pencil, paste the entry into the programme you want, add a comma between entries, and commit. GitHub Pages republishes within about a minute.

Each entry:

```json
{ "id": "11-char YouTube id", "title": "As shown on YouTube", "channel": "Uploader", "start": 0 }
```

`start` is the second the mix begins from. Entries play in order and repeat.

## Programmes

`continuous` plays at all times. `friday` is Friday Night Sessions; the site opens on it from Friday 20:00 to Saturday 06:00 in the listener's local time. Both are on-demand playback. The badge reads Live only when YouTube reports the current video is a live stream.

## Behaviour on failure

Removed, private, region-blocked or embed-disabled videos are skipped with a short notice. If every entry in a programme fails, playback stops and says so.

## Limits

Each listener runs their own playback, so there is no shared timeline. Mobile browsers pause YouTube embeds when the screen locks; this is YouTube's rule and cannot be worked around without breaking its terms.
