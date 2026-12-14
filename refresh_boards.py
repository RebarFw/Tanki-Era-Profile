import json
from http.client import HTTPConnection
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import time


CACHE = Path(__file__).resolve().parent / 'cache'
BOARD_NUMBERS = ('rank', 'playerRank', 'kills', 'deaths', 'minesPlaced')


def leaderboard(period):
    connection = HTTPConnection('127.0.0.1', 9090, timeout=5)
    try:
        connection.request('GET', f'/api/stats/leaderboard/mines?limit=100&period={period}')
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError('Leaderboard offline')
        rows = json.loads(response.read(256 * 1024))['entries']
        if not rows and period == 'alltime':
            raise ValueError('Empty all-time leaderboard')
        return [
            {'username': str(row['username']), **{key: int(row[key]) for key in BOARD_NUMBERS}}
            for row in rows
        ]
    finally:
        connection.close()


if __name__ == '__main__':
    CACHE.mkdir(mode=0o700, exist_ok=True)
    snapshot = {period: leaderboard(period) for period in ('alltime', 'weekly')}
    snapshot['updatedAt'] = int(time())
    with NamedTemporaryFile(mode='w', dir=CACHE, delete=False) as temporary:
        json.dump(snapshot, temporary)
    Path(temporary.name).replace(CACHE / 'boards.json')
