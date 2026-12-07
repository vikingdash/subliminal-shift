# Subliminal Shift

A static listening room for underground electronic music, 1990s to 2012. It plays a curated catalogue of YouTube mixes through the official YouTube IFrame Player, advances automatically, and loops when the catalogue ends. Nothing is downloaded or rehosted; YouTube's player, controls, branding and ads stay visible.

## Adding a mix

Open `/add.html` on the live site and paste a YouTube link. The page plays it muted in the official player to confirm it embeds, shows the title, channel and length, and flags it if the chosen programme already has it. Save opens a prefilled GitHub issue; submit it while signed in as the repository owner.

The `Add mix` GitHub Action then checks the link again with YouTube, rejects duplicates and links that cannot be embedded, commits `catalogue.json`, replies on the issue and closes it. The stream updates within about a minute. Issues from anyone other than the owner are ignored. The same action can be run from the Actions tab with **Run workflow**.

No credentials live in the site. Saving relies on the owner's GitHub sign-in and the action's own short-lived token, which never leaves GitHub.

Each catalogue entry:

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
