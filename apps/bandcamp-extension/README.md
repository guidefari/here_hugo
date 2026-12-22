# Listening room for Bandcamp

Counts what you play on bandcamp.com in the [Listening room](https://music.guidefari.com).

A play counts after half the track or four minutes, whichever comes first. Tracks of 30 seconds or
less never count. Skipped-over, paused and muted time is not counted.

The site also shows what is playing now. A track appears once a few seconds have been heard, and goes
when it is paused, skipped or turned off, or about two minutes after the browser goes quiet. If Spotify
is playing too, whichever started most recently shows.

## Install

1. `bun install`, then `bun run build` in this folder.
2. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist`.
3. Sign in on the page that opens, then play a track.

## Update

`BANDCAMP_EXTENSION_HOST=<user@host> bun run ship` builds and copies the files to
`~/Applications/bandcamp-extension` on that Mac. The extension checks its folder every five minutes.
When `build.txt` changes and no Bandcamp tab is making sound, it restarts and reconnects open tabs.
It tries each build once.

It covers bandcamp.com and its subdomains. Shops on their own domains, embedded players and the phone
app are not covered.

## Test

`bun run test` checks the counting rules. `bun scripts/e2e.ts <built extension folder>` runs the whole
flow in Helium with a temporary profile against a local stand-in, muted. Build for it with
`BANDCAMP_RESOURCE=http://127.0.0.1:4597/api/bandcamp BANDCAMP_ISSUER=http://127.0.0.1:4597`.

## Sign-in

Only `/api/bandcamp` is behind Cloudflare Access. Its application is `infra/music-access.run.ts`,
deployed by hand with `MUSIC_OWNER_EMAIL` set. The Worker checks the token again using the
`BANDCAMP_ACCESS_ISSUER` and `BANDCAMP_ACCESS_AUDIENCE` GitHub variables.

Access refuses registration and token requests that carry a browser `Origin`. So the client was
registered once from outside the browser (`bandcampClientId`, which is public), and token requests go
through `/api/connect/bandcamp`. If Cloudflare ever forgets the client, register it again with the
same callback and update the ID.
