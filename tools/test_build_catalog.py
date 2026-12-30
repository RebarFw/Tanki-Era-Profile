import io
import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

import build_catalog as catalog


class HullTests(unittest.TestCase):
    def test_hull_starting_at_m1_keeps_its_level(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            items = root / 'garage/items/hulls'
            items.mkdir(parents=True)
            catalog.write_json(items / 'car.json', {
                'id': 'car', 'name': 'Car',
                'modifications': {'1': {'previewResourceId': 12, 'object3ds': 34}},
            })
            for resource in (12, 34):
                (root / f'static/original/{resource}/1').mkdir(parents=True)
            Image.new('RGB', (8, 8)).save(root / 'static/original/12/1/image.png')
            output = root / 'output'
            with patch.object(catalog, 'OUTPUT', output), patch.object(catalog, 'build_model'):
                catalog.build(root)
            entry = catalog.read_json(output / 'catalog.json')['car']
            self.assertEqual(entry['levels'], [None, {'model': 34}])
            self.assertTrue((output / 'items/car-1.webp').is_file())


class PaintTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.output = self.root / 'output'
        output = patch.object(catalog, 'OUTPUT', self.output)
        output.start()
        self.addCleanup(output.stop)
        for directory in ['paints', 'animations']:
            (self.output / directory).mkdir(parents=True)

    def animated(self, frames):
        pixels = [(255, 0, 0), (0, 255, 0), (0, 0, 255)] + [(0, 0, 0)] * 3
        image = Image.new('RGB', (2, 3))
        image.putdata(pixels)
        data = io.BytesIO()
        image.save(data, format='PNG')
        header = struct.pack('>IHcI', 1, 1, b'i', len(data.getvalue()))
        (self.root / 'image.tara').write_bytes(header + data.getvalue())
        catalog.write_json(self.root / 'properties.json', {
            'weight': 1, 'height': 1, 'numFrames': frames, 'fps': 24,
        })

    def test_partial_last_row_and_solid_color_frames(self):
        self.animated(3)
        entry = {}
        catalog.build_paint(self.root, 'cycle', entry)
        self.assertEqual(entry['animation'], {'width': 1, 'height': 1, 'frames': 3, 'fps': 24})
        with Image.open(self.output / 'animations/cycle.webp') as atlas:
            self.assertEqual(atlas.size, (2, 2))
            self.assertEqual(atlas.getpixel((0, 1)), (0, 0, 255))
        with Image.open(self.output / 'paints/cycle.webp') as poster:
            self.assertEqual(poster.size, (1, 1))
            self.assertGreater(poster.getpixel((0, 0))[0], 240)

    def test_missing_frames_are_rejected(self):
        self.animated(7)
        with self.assertRaises(ValueError):
            catalog.build_paint(self.root, 'bad', {})

    def test_static_paint_only_exports_a_texture(self):
        Image.new('RGB', (16, 16)).save(self.root / 'image.png')
        entry = {}
        catalog.build_paint(self.root, 'still', entry)
        self.assertNotIn('animation', entry)
        self.assertTrue((self.output / 'paints/still.webp').is_file())
        self.assertFalse((self.output / 'animations/still.webp').exists())


if __name__ == '__main__':
    unittest.main()
