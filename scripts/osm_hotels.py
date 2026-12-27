"""Extract hotels from an OpenStreetMap .osm.pbf file into a small JSON file.

Used by .github/workflows/osm-hotels.yml, which downloads a country file from Geofabrik and runs:
    python scripts/osm_hotels.py egypt.osm.pbf osm/egypt-hotels.json
Each hotel gets its OSM element ("way/123"), a point (the node, or the middle of a building outline),
and the tags the app uses: names, stars, address, website, phone.
Data © OpenStreetMap contributors, ODbL.
"""
import json
import sys

import osmium

KINDS = {'hotel', 'motel', 'hostel', 'guest_house'}
TAGS = ('name', 'name:en', 'name:ar', 'tourism', 'stars', 'website', 'contact:website', 'phone', 'contact:phone',
        'addr:street', 'addr:housenumber', 'addr:suburb', 'addr:city', 'addr:district', 'addr:province', 'addr:country', 'is_in:city',
        'wikidata', 'wikimedia_commons', 'image')


class Hotels(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.out = []

    def keep(self, kind, obj, lat, lon):
        tags = {k: obj.tags[k] for k in TAGS if k in obj.tags}
        if tags.get('tourism') not in KINDS or not (tags.get('name') or tags.get('name:en')):
            return
        self.out.append({'osm': f'{kind}/{obj.id}', 'lat': round(lat, 7), 'lon': round(lon, 7), 'tags': tags})

    def node(self, n):
        if 'tourism' in n.tags and n.location.valid():
            self.keep('node', n, n.location.lat, n.location.lon)

    def way(self, w):
        if 'tourism' not in w.tags:
            return
        pts = [(nd.lat, nd.lon) for nd in w.nodes if nd.location.valid()]
        if pts:
            self.keep('way', w, sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    h = Hotels()
    h.apply_file(src, locations=True)
    h.out.sort(key=lambda x: x['osm'])
    with open(dst, 'w', encoding='utf-8') as f:
        json.dump({'source': '© OpenStreetMap contributors (ODbL), via Geofabrik', 'hotels': h.out}, f, ensure_ascii=False, indent=0)
    stars = sum(1 for x in h.out if 'stars' in x['tags'])
    print(f'{len(h.out)} hotels, {stars} with stars -> {dst}')
