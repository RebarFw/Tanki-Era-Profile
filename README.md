# Tanki Era player profiles

Run `python3 -B server.py` from this folder. The preview listens on `127.0.0.1:8765` and serves `public/` and read-only JSON routes. Frontend edits take effect on refresh. The preview has no database connection and never contacts the game on a visitor's behalf.

- `/` opens LoveSick's profile. `/player/<username>` looks up an account case-insensitively, including those with no mine placements. `/api/players` lists names and XP for search. `/api/player/<username>` returns combat totals, XP, equipped and owned equipment with levels, five supply counters and `updatedAt` in Unix seconds.
- `/leaderboard` displays all-time and weekly mine standings via `/api/alltime` and `/api/weekly`. Neither board is required to load a player.
- `/demo/Perfect` is a separate sample. Per-item XP and time, lifetime crystals earned, gold boxes and total time played are not in the live export. Never substitute demo values or a private currency balance.

## Hourly snapshots

- The system timer `tanki-era-profiles.timer` runs `exporter/ProfileExport.java` as `tanki-era` at the top of each hour. It checks the active account service, then uses two fixed SELECT queries in one transaction on its local H2 TCP connection. It never opens the database file. The result is `/var/lib/tanki-era-profiles/players.json`. To test the website with an offline fixture, set `PROFILE_SNAPSHOT` on the preview process.
- The `desktop` user timer `tanki-era-profile-boards.timer` runs `refresh_boards.py` once an hour, fetching the two mine lists from localhost port 9090 (100 entries each) into `cache/boards.json`. This is independent of the existing mine leaderboard publisher.
- Both writers replace files atomically only on success. A failed export keeps the last snapshot. The preview parses new versions on demand and keeps the previous good data in memory on read errors. Open live pages recheck the cached data once each hour after publication, deferring hidden tabs until visible. The profile clock uses the visitor's time zone and marks a missed hourly update as delayed after a 65-second grace period.
- Check `systemctl list-timers tanki-era-profiles.timer`, `systemctl --user list-timers tanki-era-profile-boards.timer`, and the two snapshot modification times. Do not expose the cache directory, runtime files, account service or raw database.

For a new deployment, compile `exporter/ProfileExport.java` using JDK 21 with `javac -proc:none -cp /opt/Tanki-Era/Server/Runtime/build/libs/server.jar -d .build exporter/ProfileExport.java`. After reviewing the class and units, run `sh exporter/install.sh` as an administrator once. As `desktop` in this directory, link the board units with `systemctl --user link "$PWD"/tanki-era-profile-boards.{service,timer}`, reload the user manager and enable the timer with `systemctl --user enable --now tanki-era-profile-boards.timer`. Start `tanki-era-profile-boards.service` once to seed the board cache.

## Garage assets

The live tank is rendered on the user's device at load and on rotation, not by the game server. `public/assets/garage` is prebuilt. To rebuild after a game asset change, run `python3 tools/build_catalog.py <extracted-assets-root> <battle-feed-icons-directory>` with Pillow installed. The root must contain `garage/items` and `static/original`. The builder prepares level-specific previews, protection values, model geometry and textures, and static swatches using the first frame of animated paints. It is not part of the hourly export.

## Temporary VPS preview

The preview and the Cloudflare quick tunnel are transient services under the `desktop` user. Check them with `systemctl --user status tanki-era-profile-preview tanki-era-profile-tunnel`. Restart only the Python service after backend changes to keep the current URL. Stop both with `systemctl --user stop tanki-era-profile-tunnel tanki-era-profile-preview`.

After a reboot or after stopping both services, run these from this folder as `desktop`:

```sh
systemd-run --user --unit=tanki-era-profile-preview --collect --property=Restart=on-failure --property=RestartSec=5 --property=NoNewPrivileges=yes --working-directory="$PWD" /usr/bin/python3 -B server.py
systemd-run --user --unit=tanki-era-profile-tunnel --collect --property=NoNewPrivileges=yes --property=Restart=on-failure --property=RestartSec=10 /home/desktop/.t3/tools/cloudflared/2026.10.4/linux-x64/cloudflared tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:8765
journalctl --user -u tanki-era-profile-tunnel -n 40 --no-pager
```

Each new tunnel gets a new public `trycloudflare.com` hostname. Use the most recent hostname from the log and append `/player/LoveSick`. No other game endpoints are tunneled.
