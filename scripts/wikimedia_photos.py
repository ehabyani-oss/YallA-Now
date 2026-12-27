"""Find a free-licensed photo on Wikimedia Commons for hotels that OpenStreetMap links to Wikidata or Commons.

Reads the hotel JSON files made by osm_hotels.py and writes one JSON file:
    { "way/123": { "file": "File:X.jpg", "url": <960px thumbnail>, "page": <Commons file page>,
                   "author": "...", "license": "CC BY-SA 4.0", "license_url": "..." }, ... }
Sources, in order: the OSM "wikimedia_commons" tag (a File:), an "image" tag that points at a Commons file, then the
Wikidata item's image (P18). Only files whose license Commons reports are kept, because the app must credit them.
Usage: python scripts/wikimedia_photos.py out/*-hotels.json out/wikimedia-photos.json
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request

UA = 'YallaNow-hotel-app/0.1 (learning project; OSM hotel photos)'


def get(url, params):
    req = urllib.request.Request(url + '?' + urllib.parse.urlencode(params), headers={'User-Agent': UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:  # network hiccup or 429: back off
            print('retry', attempt, e)
            time.sleep(5 * (attempt + 1))
    return {}


def chunks(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


def commons_file(tag):
    """'File:X.jpg', 'X.jpg' or a commons URL -> 'File:X.jpg' (None if it isn't a single file)."""
    if not tag:
        return None
    tag = tag.strip()
    m = re.search(r'commons\.wikimedia\.org/wiki/(File:[^?#]+)', tag)
    if m:
        return urllib.parse.unquote(m.group(1)).replace('_', ' ')
    if tag.lower().startswith('file:'):
        return 'File:' + tag[5:].strip()
    return None


def text(v):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', v or ''))).strip()


def main(paths, dst):
    hotels = [h for p in paths for h in json.load(open(p))['hotels']]
    want = {}   # osm -> File:
    qids = {}   # osm -> Q123
    for h in hotels:
        t = h['tags']
        f = commons_file(t.get('wikimedia_commons')) or commons_file(t.get('image'))
        if f:
            want[h['osm']] = f
        elif re.fullmatch(r'Q[0-9]+', t.get('wikidata', '')):
            qids[h['osm']] = t['wikidata']
    print(len(want), 'Commons files from tags,', len(qids), 'Wikidata items to check')

    by_q = {}
    for batch in chunks(sorted(set(qids.values())), 50):
        d = get('https://www.wikidata.org/w/api.php', {'action': 'wbgetentities', 'ids': '|'.join(batch), 'props': 'claims', 'format': 'json'})
        for q, ent in (d.get('entities') or {}).items():
            for c in (ent.get('claims') or {}).get('P18', [])[:1]:
                v = c.get('mainsnak', {}).get('datavalue', {}).get('value')
                if v:
                    by_q[q] = 'File:' + v
        time.sleep(1)
    for osm, q in qids.items():
        if q in by_q:
            want[osm] = by_q[q]
    print(len(want), 'hotels with a candidate photo')

    info = {}
    for batch in chunks(sorted(set(want.values())), 50):
        d = get('https://commons.wikimedia.org/w/api.php', {
            'action': 'query', 'titles': '|'.join(batch), 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|mime',
            'iiurlwidth': 960, 'iiextmetadatafilter': 'Artist|LicenseShortName|LicenseUrl|AttributionRequired',
            'format': 'json', 'formatversion': 2})
        norm = {n['to']: n['from'] for n in (d.get('query') or {}).get('normalized', [])}
        for page in (d.get('query') or {}).get('pages', []):
            ii = (page.get('imageinfo') or [None])[0]
            if not ii or not str(ii.get('mime', '')).startswith('image/'):
                continue
            meta = ii.get('extmetadata') or {}
            lic = text(meta.get('LicenseShortName', {}).get('value'))
            if not lic or not ii.get('thumburl'):
                continue
            rec = {'file': page['title'], 'url': ii['thumburl'], 'page': ii.get('descriptionurl'),
                   'author': text(meta.get('Artist', {}).get('value'))[:200] or None,
                   'license': lic[:60], 'license_url': (meta.get('LicenseUrl', {}).get('value') or None)}
            info[page['title']] = rec
            if page['title'] in norm:
                info[norm[page['title']]] = rec
        time.sleep(1)
    out = {osm: info[f] for osm, f in sorted(want.items()) if f in info}
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(len(out), 'hotels with a credited photo ->', dst)


if __name__ == '__main__':
    main(sys.argv[1:-1], sys.argv[-1])
