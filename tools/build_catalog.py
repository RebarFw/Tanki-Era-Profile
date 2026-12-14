import argparse
import io
import json
import re
import struct
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance


OUTPUT = Path(__file__).resolve().parents[1] / 'public/assets/garage'
SOURCES = {'all': 'all damage', 'mine': 'Mines', 'flamethrower': 'Firebird'}


def read_json(path):
    raw = path.read_text(encoding='utf-8-sig')
    return json.loads(re.sub(r',\s*([}\]])', r'\1', raw))


def write_json(path, value):
    path.write_text(json.dumps(value, separators=(',', ':'), allow_nan=False))


def resource(root, identifier):
    return max((root / 'static/original' / str(identifier)).iterdir(), key=lambda entry: int(entry.name))


def image(folder, name='image', mask='alpha'):
    if (folder / f'{name}.png').exists():
        return Image.open(folder / f'{name}.png').convert('RGBA')
    result = Image.open(folder / f'{name}.jpg').convert('RGBA')
    if (folder / f'{mask}.jpg').exists():
        alpha = Image.open(folder / f'{mask}.jpg').convert('L')
        result.putalpha(alpha.resize(result.size))
    return result


def paint_tile(folder):
    if not (folder / 'image.tara').exists():
        return image(folder).convert('RGB')
    meta = read_json(folder / 'properties.json')
    archive = io.BytesIO((folder / 'image.tara').read_bytes())
    entries = []
    for index in range(int.from_bytes(archive.read(4), 'big')):
        key = archive.read(int.from_bytes(archive.read(2), 'big'))
        entries.append((key, int.from_bytes(archive.read(4), 'big')))
    for key, size in entries:
        data = archive.read(size)
        if key == b'i':
            atlas = Image.open(io.BytesIO(data))
            return atlas.crop((0, 0, meta['weight'], meta['height'])).convert('RGB')
    raise ValueError(f'No paint in {folder}')


def thumbnail(folder, icons, source):
    preview = image(folder)
    icon = icons / f'{source}.png'
    if source and icon.exists():
        overlay = Image.open(icon).convert('RGBA')
        overlay = overlay.resize((overlay.width * 2, overlay.height * 2), Image.Resampling.LANCZOS)
        preview.alpha_composite(overlay, ((preview.width - overlay.width) // 2, (preview.height - overlay.height) // 2))
    bounds = preview.getchannel('A').point(lambda value: 255 if value > 40 else 0).getbbox()
    preview = preview.crop(bounds)
    preview.thumbnail((340, 220), Image.Resampling.LANCZOS)
    return ImageEnhance.Brightness(preview).enhance(1.18)


def read_meshes(path):
    data = path.read_bytes()
    meshes = {}
    arrays = {0x4110: ('points', '<3f'), 0x4120: ('faces', '<3H2x'), 0x4140: ('uv', '<2f')}

    def chunks(start, end, mesh=None):
        while start + 6 <= end:
            code, length = struct.unpack_from('<HI', data, start)
            offset = start + 6
            stop = start + length
            if length < 6 or stop > end:
                raise ValueError(f'Invalid mesh chunk in {path}')
            if code in (0x4D4D, 0x3D3D, 0x4100):
                chunks(offset, stop, mesh)
            elif code == 0x4000:
                split = data.index(b'\x00', offset, stop)
                name = data[offset:split].decode('latin1').lower()
                meshes[name] = {}
                chunks(split + 1, stop, meshes[name])
            elif code in arrays:
                key, layout = arrays[code]
                count, = struct.unpack_from('<H', data, offset)
                size = struct.calcsize(layout)
                mesh[key] = list(struct.iter_unpack(layout, data[offset + 2:offset + 2 + count * size]))
            elif code == 0x4160:
                mesh['origin'] = struct.unpack_from('<3f', data, offset + 36)
            start = stop

    chunks(0, len(data))
    return meshes


def build_model(folder, part, model):
    meshes = read_meshes(folder / 'object.3ds')
    mesh = meshes[part]
    origin = list(mesh['origin'])
    if part == 'turret':
        horizontal = [point[0] for point in mesh['points']]
        if not min(horizontal) <= origin[0] <= max(horizontal):
            origin[0] = (min(horizontal) + max(horizontal)) / 2
        origin[2] = min(point[2] for point in mesh['points'])

    def relative(point):
        return [round(coord - offset, 3) for coord, offset in zip(point, origin)]

    geometry = {
        'vertices': [relative(point) + [round(tex_u, 6), round(1 - tex_v, 6)]
                     for point, (tex_u, tex_v) in zip(mesh['points'], mesh['uv'], strict=True)],
        'faces': mesh['faces'],
    }
    if part == 'hull':
        mount = next(value for key, value in meshes.items() if key.startswith('mount'))
        geometry['mount'] = relative(mount['origin'])
    write_json(OUTPUT / 'models' / f'{model}.json', geometry)

    if (folder / 'lightmap.jpg').exists():
        detail = image(folder, 'details', 'details_alpha')
        light = Image.open(folder / 'lightmap.jpg').convert('L').resize(detail.size)
        gain = light.point(lambda value: min(255, 80 * (value / 90) ** 1.25))
        gain = ImageChops.multiply(gain, ImageChops.invert(detail.getchannel('A')))
    else:
        detail = image(folder, 'turret').convert('RGB').convert('RGBA')
        gain = Image.new('L', detail.size)
    packed = Image.new('RGB', (detail.width, detail.height * 2))
    packed.paste(detail, mask=detail.getchannel('A'))
    packed.paste(gain, (0, detail.height))
    packed.save(OUTPUT / 'models' / f'{model}.webp', quality=94)


def build(root, icons):
    for directory in ('items', 'models', 'paints'):
        (OUTPUT / directory).mkdir(exist_ok=True, parents=True)
    catalog = {}
    models = set()
    for category in ('weapons', 'hulls', 'paints', 'protections'):
        for path in sorted((root / 'garage/items' / category).glob('*.json')):
            item = read_json(path)
            key = item['id']
            if not re.fullmatch(r'[a-zA-Z0-9._-]+', key) or key in catalog:
                raise ValueError(key)
            name = item['name']
            entry = {'name': name if isinstance(name, str) else name['en'], 'levels': []}
            source = item.get('damageSource')
            if source:
                entry['against'] = SOURCES.get(source, source.title())
            if category == 'paints':
                tile = paint_tile(resource(root, item['coloring']))
                tile.thumbnail((256, 256), Image.Resampling.LANCZOS)
                tile.save(OUTPUT / 'paints' / f'{key}.webp', quality=95)
            levels = item.get('modifications', {'0': item})
            for index in range(len(levels)):
                spec = levels[str(index)]
                preview = levels['0'] if key == 'juggernaut' and index > 1 else spec
                art = thumbnail(resource(root, preview['previewResourceId']), icons, source)
                art.save(OUTPUT / 'items' / f'{key}-{index}.webp', quality=94)
                level = {}
                if source:
                    level['resistance'] = spec['resistance']
                if category in ('weapons', 'hulls'):
                    model = level['model'] = spec['object3ds']
                    if model not in models:
                        build_model(resource(root, model), 'hull' if category == 'hulls' else 'turret', model)
                        models.add(model)
                entry['levels'].append(level)
            catalog[key] = entry
    if not catalog or not models:
        raise ValueError('Missing garage assets')
    write_json(OUTPUT / 'catalog.json', catalog)
    print(f'{len(catalog)} items, {len(models)} unique models')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('icons', type=Path)
    args = parser.parse_args()
    build(args.root, args.icons)
