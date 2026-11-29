"""Build Going Once's cars: real auction sales from Wikipedia's "List of most expensive cars sold at
auction", one sale per model (its priciest), each with a freely licensed photo of that model from the
model's Wikipedia article (Wikimedia Commons), credited.

    python tools/fetch-cars.py        (needs: requests, Pillow)

Writes cars.js (the list) and public/cars/<id>.jpg (photos, 960 px wide).
"""
import json, os, re, hashlib, io, html, sys, time
import requests
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'cars')
UA = {'User-Agent': 'AnswersPartyGame/1.0 (https://github.com/dexdidthat/claude)'}  # the same as wiki.js
API = 'https://en.wikipedia.org/w/api.php'
SKIP = {'Ferrari', 'Mercedes-Benz', 'Ferrari P', 'Duesenberg', 'Bugatti', 'Alfa Romeo', 'Aston Martin', 'Porsche', 'Jaguar'}

def get(url, **params):
    # Wikipedia asks bots to go gently: a pause between calls, and back off when told to
    for wait in (1, 10, 40, 90, 180):
        time.sleep(wait)
        r = requests.get(url, params=params, headers=UA, timeout=40)
        if r.status_code != 429: r.raise_for_status(); return r
    r.raise_for_status()

def link_text(s):
    m = re.search(r'\[\[([^\]|]+)(?:\|([^\]]+))?\]\]', s)
    return (m.group(1).strip(), (m.group(2) or m.group(1)).strip()) if m else (None, re.sub(r'<[^>]+>|\{\{[^}]*\}\}', '', s).strip())

def sales():
    t = get(API, action='parse', page='List_of_most_expensive_cars_sold_at_auction', prop='wikitext', format='json', formatversion=2).json()['parse']['wikitext']
    start = t.index('{| class="wikitable sortable"')
    table = t[start:t.index('\n|}', start)]
    out = []
    for r in re.split(r'\n\|-[^\n]*', table)[1:]:
        cells = [c.strip() for c in re.split(r'\n\|(?!\})', '\n' + r.strip())[1:]]
        if len(cells) < 7: continue
        date, my, car, _sn, auct, loc, price = cells[:7]
        pm, ym = re.search(r'Currency\|([\d,]+)', price), re.search(r'(\d{4})', date)
        page, name = link_text(car)
        if not pm or not page or not ym or int(pm.group(1).replace(',', '')) < 1000000: continue
        out.append({'page': page.split('#')[0], 'name': re.sub(r'\s+', ' ', html.unescape(name)), 'year': re.sub(r'\D', '', my)[:4],
                    'sold': int(ym.group(1)), 'auction': link_text(auct)[1], 'where': re.sub(r'\[\[(?:[^\]|]+\|)?([^\]]+)\]\]', r'\1', loc).strip(), 'price': int(pm.group(1).replace(',', ''))})
    return out

def strip(h): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(h or ''))).strip()

def chunks(xs, n=40):
    for i in range(0, len(xs), n): yield xs[i:i + n]


def main():
    best = {}
    for s in sales():
        if s['page'] in SKIP: continue
        if s['page'] not in best or s['price'] > best[s['page']]['price']: best[s['page']] = s
    print(len(best), 'models')
    os.makedirs(OUT, exist_ok=True)
    # 1. Each model article's lead photo (40 articles a request)
    lead = {}
    for part in chunks(list(best)):
        q = get(API, action='query', prop='pageimages', piprop='name', titles='|'.join(part), redirects=1, format='json', formatversion=2).json()['query']
        back = {}
        for k in ('normalized', 'redirects'):
            for m in q.get(k, []): back[m['to']] = back.get(m['from'], m['from'])
        for pg in q['pages']:
            if pg.get('pageimage'): lead[back.get(pg['title'], pg['title'])] = pg['pageimage']
    print(len(lead), 'with a photo')
    # 2. Licence, author and a 1280 px copy from Commons (40 files a request)
    files = sorted(set(lead.values())); info = {}
    for part in chunks(files):
        q = get('https://commons.wikimedia.org/w/api.php', action='query', prop='imageinfo', iiprop='extmetadata|url', iiurlwidth=960, titles='|'.join('File:' + f for f in part), format='json', formatversion=2).json()['query']
        norm = {m['to']: m['from'] for m in q.get('normalized', [])}
        for pg in q['pages']:
            if pg.get('imageinfo'): info[norm.get(pg['title'], pg['title'])[5:]] = pg['imageinfo'][0]
    cars = []
    for page, s in best.items():
        f = lead.get(page); ii = info.get(f) if f else None
        if not ii: print('  no free photo:', page); continue
        em = ii['extmetadata']
        lic = strip(em.get('LicenseShortName', {}).get('value'))
        if not re.search(r'CC|Public domain|PD', lic, re.I): print('  license?', page, lic); continue
        cid = hashlib.sha1(page.encode()).hexdigest()[:10]
        dest = os.path.join(OUT, cid + '.jpg')
        try:
            if os.path.exists(dest): img = Image.open(dest)  # already fetched last time
            else:
                # A standard-size (960 px) thumbnail, from the same host as the originals
                url = re.sub(r'^https://thumb\.wikimedia\.org/', 'https://upload.wikimedia.org/', (ii.get('thumburl') or ii['url']).split('?')[0])
                time.sleep(4)
                try: img = Image.open(io.BytesIO(get(url).content)).convert('RGB')
                except Exception:  # fall back to the 500 px size, which Wikimedia usually has ready
                    img = Image.open(io.BytesIO(get(url.replace('/960px-', '/500px-')).content)).convert('RGB')
        except Exception as e:
            print('  download failed', page, e); continue
        if img.width < 480 or img.width < img.height * 1.05: print('  too small or not landscape:', page); continue
        if not os.path.exists(dest): img.thumbnail((960, 960)); img.save(dest, quality=82)
        artist = strip(em.get('Artist', {}).get('value'))[:70]
        cars.append({**s, 'id': cid, 'credit': f"{artist}, {lic} · Wikimedia Commons" if artist else f"{lic} · Wikimedia Commons"})
        print('  ok', s['year'], s['name'], s['price'], flush=True)
    with open(os.path.join(ROOT, 'cars.js'), 'w') as fh:
        fh.write('// Going Once: real auction sales (Wikipedia, "List of most expensive cars sold at auction"), one per model,\n')
        fh.write('// with a freely licensed photo of the model. Built by tools/fetch-cars.py; prices in US dollars incl. buyer\'s premium.\n')
        fh.write('module.exports = ' + json.dumps(cars, indent=1, ensure_ascii=False) + ';\n')
    print(len(cars), 'cars written')


if __name__ == '__main__':
    main()
