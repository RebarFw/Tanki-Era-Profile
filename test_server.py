import json
import unittest

from server import profiles


class DroneProfileTest(unittest.TestCase):
    def profile(self, **drone_counts):
        row = {
            'username': 'Example', 'xp': 500, 'kills': 3, 'deaths': 2,
            'equipped': {}, 'items': [],
            'supplies': dict(health=1, armor=2, double_damage=3, n2o=4, mine=5, **drone_counts),
        }
        index, players = profiles({'updatedAt': 100, 'players': [row]})
        self.assertEqual(json.loads(index), [{'username': 'Example', 'xp': 500}])
        return json.loads(players['example'])['supplies']

    def test_legacy_snapshot_still_loads(self):
        self.assertEqual(self.profile(), dict(health=1, armor=2, double_damage=3, n2o=4, mine=5))

    def test_only_activation_counts_are_public(self):
        counters = self.profile(drone_booster=15, drone_lifeguard=0, battery=89)
        self.assertEqual(counters['drone_booster'], 15)
        self.assertEqual(counters['drone_lifeguard'], 0)
        self.assertNotIn('battery', counters)
        self.assertEqual(sum(counters.values()), 30)


if __name__ == '__main__':
    unittest.main()
