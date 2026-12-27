import json
import mimetypes
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / 'public'
BOARDS = ROOT / 'cache/boards.json'
PROFILES = Path(os.environ.get('PROFILE_SNAPSHOT', '/var/lib/tanki-era-profiles/players.json'))
SUPPLIES = ('health', 'armor', 'double_damage', 'n2o', 'mine')
DRONES = ('drone_booster', 'drone_lifeguard')
CATEGORIES = ('weapon', 'hull', 'paint', 'protection')


def item_id(key):
    if not isinstance(key, str) or not re.fullmatch(r'[a-zA-Z0-9_.-]{1,100}', key):
        return None
    return key


def profiles(snapshot):
    players = {}
    index = []
    for row in snapshot['players']:
        name = row['username']
        profile = {'username': name, 'xp': int(row['xp'])}
        index.append(profile.copy())
        profile['premium'] = row.get('premium') is True
        profile.update(kills=int(row['kills']), deaths=int(row['deaths']))
        profile['supplies'] = {key: int(row['supplies'][key]) for key in SUPPLIES}
        # Older snapshots predate tracking. Keep serving them until the next successful export.
        if all(key in row['supplies'] for key in DRONES):
            profile['supplies'].update({key: int(row['supplies'][key]) for key in DRONES})
        profile['items'] = [
            [kind, key, int(level)] for kind, key, level in row['items']
            if kind in CATEGORIES and item_id(key) and 0 <= int(level) <= 3
        ]
        equipped = row['equipped']
        profile['equipped'] = {kind: item_id(equipped.get(kind)) for kind in ('weapon', 'hull', 'paint')}
        profile['equipped']['protection'] = [key for key in equipped.get('protection', []) if item_id(key)]
        profile['updatedAt'] = int(snapshot['updatedAt'])
        players[name.casefold()] = json.dumps(profile).encode()
    if not index:
        raise ValueError('Empty player export')
    return json.dumps(index).encode(), players


class Snapshot:
    def __init__(self, path, parse):
        self.path = path
        self.parse = parse
        self.version = self.data = None
        self.lock = Lock()

    def get(self):
        with self.lock:
            try:
                version = self.path.stat().st_mtime_ns
                if self.version != version:
                    self.data = self.parse(json.loads(self.path.read_bytes()))
                    self.version = version
            except (OSError, ValueError, KeyError, TypeError):
                if self.data is None:
                    raise
            return self.data


accounts = Snapshot(PROFILES, profiles)
boards = Snapshot(BOARDS, lambda data: {key: json.dumps(data[key]).encode() for key in ('alltime', 'weekly')})


class ProfileHandler(BaseHTTPRequestHandler):
    server_version = 'TankiEra'
    sys_version = ''

    def reply(self, status, content, mime='text/plain', cache='no-store'):
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', cache)
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Robots-Tag', 'noindex, nofollow')
        self.send_header('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(content)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path.startswith('/api/'):
            try:
                if path in ('/api/alltime', '/api/weekly'):
                    payload = boards.get()[path.split('/')[-1]]
                elif path == '/api/players':
                    payload = accounts.get()[0]
                elif path.startswith('/api/player/'):
                    name = unquote(path[len('/api/player/'):]).casefold()
                    payload = accounts.get()[1].get(name)
                else:
                    payload = None
            except (OSError, ValueError, KeyError, TypeError):
                return self.reply(503, b'{"error":"Snapshot unavailable"}', 'application/json')
            if payload is None:
                return self.reply(404, b'{"error":"Not found"}', 'application/json')
            return self.reply(200, payload, 'application/json')

        if path in ('/', '/demo/Perfect', '/leaderboard') or re.fullmatch('/player/[^/]{1,256}', path):
            path = '/index.html'
        target = (PUBLIC / path.lstrip('/')).resolve()
        if not target.is_relative_to(PUBLIC) or not target.is_file():
            return self.reply(404, b'Not found')
        mime = mimetypes.guess_type(target.name)[0] or 'application/octet-stream'
        cache = 'public, max-age=3600' if path.startswith('/assets/') else 'no-cache'
        self.reply(200, target.read_bytes(), mime, cache)

    do_HEAD = do_GET


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8765), ProfileHandler).serve_forever()
