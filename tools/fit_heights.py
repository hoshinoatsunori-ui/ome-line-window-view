"""Fit the heights of the buildings round the stations to measured ones.

Takes the measured heights from Project PLATEAU, the 3D city models of the Ministry of Land, Infrastructure, Transport
and Tourism (https://www.mlit.go.jp/plateau/), by its CityGML API, and puts them in place of those in
public/cells/*.bld.json. Shapes and places of the buildings stay as they are, and so does the height of a building that
has no match there. A measured height goes to the very top, the ridge of a roof included; it is written as a negative
number, to tell it from the others, which are of the walls. To be run again after the cells have been fetched anew:

  python tools/fit_heights.py                  all stations of the Ome Line
  python tools/fit_heights.py 青梅 御嶽        only these
"""
import glob
import json
import math
import os
import re
import sys
import tempfile
import urllib.request
from concurrent.futures import ThreadPoolExecutor

CELLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'cells')
API = 'https://api.plateauview.mlit.go.jp/datacatalog/citygml/r:'
CLAT, CLON = 0.018, 0.022  # a cell, as in fetch_area.py
RADIUS = 300  # metres round a station
STEP = 1.5  # metres between the points a building is compared at
COVERED = 0.4  # share of either building that has to lie on the other, at least: a low wing is not as tall as its tower
STATIONS = ('立川 西立川 東中神 中神 昭島 拝島 牛浜 福生 羽村 小作 河辺 東青梅 青梅 宮ノ平 日向和田 石神前 二俣尾 軍畑 沢井 '
            '御嶽 川井 古里 鳩ノ巣 白丸 奥多摩').split()


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120)


def inside(x, y, ring):
    odd = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            odd = not odd
    return odd


def area(ring):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2


def middle(ring):
    return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)


def measured(url, near):
    """The buildings of one file that `near` takes, as [height, [[latitude, longitude], ...]]."""
    out = []
    with tempfile.TemporaryFile() as f:
        with get(url) as r:
            while part := r.read(1 << 20):
                f.write(part)
        f.seek(0)
        lines = None
        for line in f:  # they are large: one building at a time
            if b'<bldg:Building ' in line:
                lines = []
            if lines is not None:
                lines.append(line)
            if b'</bldg:Building>' in line and lines is not None:
                text, lines = b''.join(lines).decode('utf-8'), None
                h = re.search(r'<bldg:measuredHeight[^>]*>([^<]+)', text)
                g = re.search(r'<bldg:lod0(?:RoofEdge|FootPrint)>.*?<gml:posList[^>]*>([^<]+)', text, re.S)
                if not h or not g or not 2 <= float(h.group(1)) <= 300:  # -9999 stands for not known
                    continue
                v = [float(q) for q in g.group(1).split()]
                ring = [[v[k], v[k + 1]] for k in range(0, len(v) - 3, 3)]
                if len(ring) > 2 and near(*middle(ring)):
                    out.append([float(h.group(1)), ring])
    return out


def main():
    names = sys.argv[1:] or STATIONS
    marks = {}
    for path in glob.glob(os.path.join(CELLS, '*_*.json')):
        if path.endswith('.bld.json'):
            continue
        with open(path, encoding='utf-8') as f:
            for name, lat, lon, *_ in json.load(f)['stations']:
                marks.setdefault(name, []).append((lat, lon))
    lost = [n for n in names if n not in marks]
    if lost:
        sys.exit('地図にない駅: ' + ' '.join(lost))
    places = {n: middle(marks[n]) for n in names}
    lat0 = sum(p[0] for p in places.values()) / len(places)
    mlat, mlon = 111000, 111320 * math.cos(math.radians(lat0))
    flat = lambda lat, lon: ((lon - 139) * mlon, (lat - 35) * mlat)
    spots = {n: flat(*p) for n, p in places.items()}

    def station(x, y, more=0):
        n = min(spots, key=lambda k: math.hypot(spots[k][0] - x, spots[k][1] - y))
        return n if math.hypot(spots[n][0] - x, spots[n][1] - y) < RADIUS + more else None

    files = {}
    for lat, lon in places.values():
        a, o = RADIUS * 1.3 / mlat, RADIUS * 1.3 / mlon
        with get(f'{API}{lon - o:.6f},{lat - a:.6f},{lon + o:.6f},{lat + a:.6f}') as r:
            for city in json.load(r)['cities']:
                for q in city['files'].get('bldg', []):
                    files[q['url']] = f"{city['cityName']} {city['year']}"
    print(f'駅 {len(places)}、読み込むファイル {len(files)}（{"、".join(sorted(set(files.values())))}）', flush=True)

    grid = {}
    done = 0
    with ThreadPoolExecutor(4) as pool:
        for found in pool.map(lambda u: measured(u, lambda *p: station(*flat(*p), 100)), files):
            done += 1
            if done % 10 == 0:
                print(f'  {done}/{len(files)}', flush=True)
            for h, ring in found:
                ring = [flat(*p) for p in ring]
                xs, ys = [p[0] for p in ring], [p[1] for p in ring]
                box = (min(xs), min(ys), max(xs), max(ys))
                one = (h, box, ring, area(ring))
                for i in range(int(box[0] // 30), int(box[2] // 30) + 1):
                    for j in range(int(box[1] // 30), int(box[3] // 30) + 1):
                        grid.setdefault((i, j), []).append(one)

    count = {n: [0, 0, 0] for n in names}  # buildings, matched, changed by more than 3 m
    for path in sorted(glob.glob(os.path.join(CELLS, '*.bld.json'))):
        i, j = map(int, os.path.basename(path).split('.')[0].split('_'))
        with open(path) as f:
            houses = json.load(f)
        changed = False
        for house in houses:
            ring = [flat(i * CLAT + house[k] / 1e6, j * CLON + house[k + 1] / 1e6) for k in range(1, len(house), 2)]
            name = station(*middle(ring))
            if not name:
                continue
            count[name][0] += 1
            xs, ys = [p[0] for p in ring], [p[1] for p in ring]
            step = max(STEP, (max(xs) - min(xs)) / 40, (max(ys) - min(ys)) / 40)
            total, over = 0, {}
            y = min(ys) + step / 2
            while y < max(ys):
                x = min(xs) + step / 2
                while x < max(xs):
                    if inside(x, y, ring):
                        total += 1
                        for q in grid.get((int(x // 30), int(y // 30)), []):
                            if q[1][0] <= x <= q[1][2] and q[1][1] <= y <= q[1][3] and inside(x, y, q[2]):
                                over[id(q)] = (over.get(id(q), (0,))[0] + 1, q[0], q[3])
                                break
                    x += step
                y += step
            if not over:
                continue
            n, h, size = max(over.values())
            if n < total * COVERED or n * step * step < size * COVERED:
                continue
            count[name][1] += 1
            count[name][2] += abs(abs(house[0]) / 10 - h) > 3
            if house[0] != -round(h * 10):
                house[0] = -round(h * 10)
                changed = True
        if changed:
            with open(path, 'w') as f:
                json.dump(houses, f, separators=(',', ':'))
    for name, (a, b, c) in count.items():
        print(f'{name}: 建物 {a}、実測の高さ {b}（{b / max(1, a):.0%}）、3mを超える変更 {c}')
    a, b, c = (sum(v[k] for v in count.values()) for k in range(3))
    print(f'計: 建物 {a}、実測の高さ {b}（{b / max(1, a):.0%}）、3mを超える変更 {c}')


if __name__ == '__main__':
    main()
