# Tanki Era player profiles

Run `python3 -B server.py` from this folder. The preview listens on `127.0.0.1:8765` and serves `public/` and read-only JSON routes. Frontend edits take effect on refresh. The preview has no database connection and never contacts the game on a visitor's behalf.

- `/` opens LoveSick's profile. `/player/<username>` looks up an account case-insensitively, including those with no mine placements. `/api/players` lists names and XP for search. `/api/player/<username>` returns combat totals, XP, equipped and owned equipment with levels, five regular supply counters, two drone activation counters and `updatedAt` in Unix seconds.
- `supplies.drone_booster` and `supplies.drone_lifeguard` count successful battery-powered activations since 28 December 2026. The profile sums both counters into one Batteries card and counts each battery once in Supplies used. The game did not retain earlier activations. Battery stock and purchases stay private. Older snapshots omit both keys.
- Player details include a boolean `premium` flag. The exporter checks for a `premium_effect` subscription with at least one full second remaining at snapshot time. It keeps expiration times private. The profile uses the Premium rank image and label only when the flag is true.
- `/leaderboard` displays all-time and weekly mine standings via `/api/alltime` and `/api/weekly`. Neither board is required to load a player.
- `/demo/Perfect` is a separate sample. Per-item XP and time, lifetime crystals earned, gold boxes and total time played are not in the live export. Never substitute demo values or a private currency balance.

## Drone counters

Deploy the game change first. The account service creates `ERA_DRONE_USAGE` at startup. The battle worker records the active drone in the same transaction that consumes a battery. Failed attempts, rolled-back transactions and bots add no uses. The exporter only reads this table. It returns zero for accounts with no recorded activations.

After the account service is ready, install the updated exporter, refresh the snapshot and restart the user profile service to pick up the API changes. The Batteries card uses the Garage battery preview (resource 1950010), saved as a lossless WebP at `assets/items/battery.webp` in both frontends.

## Hourly snapshots

- The system timer `tanki-era-profiles.timer` runs `exporter/ProfileExport.java` as `tanki-era` at the top of each hour. It checks the active account service, then uses two fixed SELECT queries in one transaction on its local H2 TCP connection. It never opens the database file. The result is `/var/lib/tanki-era-profiles/players.json`. To test the website with an offline fixture, set `PROFILE_SNAPSHOT` on the preview process.
- The `desktop` user timer `tanki-era-profile-boards.timer` runs `refresh_boards.py` once an hour, fetching the two mine lists from localhost port 9090 (100 entries each) into `cache/boards.json`. This is independent of the existing mine leaderboard publisher.
- Both timers catch up after a missed hour. If the game is still starting, failed exports retry after 15 seconds and back off to one attempt every four minutes on systemd 254 or later. A successful export ends the retries. The next scheduled run stays on the hour.
- Both writers replace files atomically only on success. A failed export keeps the last snapshot. The preview parses new versions on demand and keeps the previous good data in memory on read errors. Open live pages recheck the cached data once each hour after publication, deferring hidden tabs until visible. The profile clock uses the visitor's time zone and marks a missed hourly update as delayed after a 65-second grace period.
- Check `systemctl list-timers tanki-era-profiles.timer`, `systemctl --user list-timers tanki-era-profile-boards.timer`, and the two snapshot modification times. Do not expose the cache directory, runtime files, account service or raw database.

For a new deployment, compile `exporter/ProfileExport.java` using JDK 21 with `javac -proc:none -cp /opt/Tanki-Era/Server/Runtime/build/libs/server.jar -d .build exporter/ProfileExport.java`. After reviewing the class and units, run `sh exporter/install.sh` as an administrator once.

## Garage assets

The profile shows the equipped tank above the overview and scrollable Garage rows. The browser renders the tank from its hull, turret and paint. The catalog keeps the original modification numbers, including hulls that start at M1. A negative turret mount hides the turret in the preview. Both real and demo profiles rotate continuously around the hull with a fixed camera. `public/assets/garage` is prebuilt. To rebuild after a game asset change, run `python3 tools/build_catalog.py <extracted-assets-root>` with Pillow installed. The root must contain `garage/items` and `static/original`. The builder prepares level-specific previews, protection values, model geometry and textures, and paint textures. It runs separately from the hourly export.

Run `python3 tools/build_catalog.py <extracted-assets-root> --paints-only` to update paints in an existing catalog. For each animated paint the builder saves the first frame in `paints/`, a WebP sprite sheet in `animations/`, and the frame dimensions, count and rate in `catalog.json`. Keep these assets in sync with the website's `profile/assets/garage/` directory. The profile and Garage detail view load a sheet only when the tank is visible and playback is enabled. The first frame doubles as the fallback. Reduced motion starts playback paused.

Run `python3 tools/build_catalog.py <extracted-assets-root> --protections-only` to refresh protection images without rewriting the catalog or other assets. Each preview combines the level's original frame with the client's Garage symbol from `tools/protection_icons/<item-id>.png`. To refresh a symbol, render `ProtectionModules.preview(new BitmapData(112, 108, true, 0), {name: itemId})` in the client and save the full transparent canvas. This preserves the glow and placement, including the individual Admin, Helper and Premium shield colors. The demo uses the same M3 previews as live profiles.

## Start the profile API at boot

For a new installation, enable lingering for the `desktop` user so its services run without an interactive login. Run these commands once as that user from `~/Tanki-Era-Profiles`.

```sh
systemctl --user link "$PWD/tanki-era-profile-preview.service" "$PWD/tanki-era-profile-boards.service" "$PWD/tanki-era-profile-boards.timer"
systemctl --user daemon-reload
systemctl --user enable --now tanki-era-profile-preview.service tanki-era-profile-boards.timer
systemctl --user start tanki-era-profile-boards.service
loginctl show-user desktop -p Linger
```

The website's HTTPS reverse proxy forwards only the four read-only API routes to port 8765. The proxy configuration and Vercel rewrites live in the website project. Keep the Python listener on loopback. Server restarts need no tunnel, hostname change or website redeploy.
