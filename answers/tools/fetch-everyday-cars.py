"""Everyday cars for Going Once: a new car's starting price (US, 2025 model year, rounded to $500)
with a freely licensed photo of the model from its Wikipedia article.

    python tools/fetch-everyday-cars.py        (needs: requests, Pillow)

The prices are each model's manufacturer's starting price for the base version, rounded; they're
there to guess at, not to shop with. Writes everyday-cars.js and public/cars/<id>.jpg.
"""
import json, os, re, hashlib, io, html, time
import requests
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'cars')
UA = {'User-Agent': 'AnswersPartyGame/1.0 (https://github.com/dexdidthat/claude)'}  # the same as wiki.js

# (name shown, Wikipedia article, starting price in US dollars)
CARS = [
    ('Toyota Corolla', 'Toyota Corolla (E210)', 22500), ('Toyota Camry', 'Toyota Camry (XV80)', 28500), ('Toyota RAV4', 'Toyota RAV4 (XA50)', 29000),
    ('Toyota Tacoma', 'Toyota Tacoma (N400)', 31500), ('Toyota 4Runner', 'Toyota 4Runner (N500)', 41000), ('Toyota Prius', 'Toyota Prius (XW60)', 28500),
    ('Toyota GR Supra', 'Toyota Supra (J29/DB)', 46500), ('Honda Civic', 'Honda Civic (eleventh generation)', 24500), ('Honda Accord', 'Honda Accord (eleventh generation)', 28500),
    ('Honda CR-V', 'Honda CR-V (sixth generation)', 30000), ('Ford F-150', 'Ford F-Series (fourteenth generation)', 38500), ('Ford Mustang', 'Ford Mustang (seventh generation)', 32500),
    ('Ford Bronco', 'Ford Bronco (sixth generation)', 40000), ('Ford Maverick', 'Ford Maverick (2022)', 28000), ('Chevrolet Silverado', 'Chevrolet Silverado (fourth generation)', 37000),
    ('Chevrolet Corvette', 'Chevrolet Corvette (C8)', 70000), ('Chevrolet Trax', 'Chevrolet Trax', 21500), ('Jeep Wrangler', 'Jeep Wrangler (JL)', 33500),
    ('Jeep Grand Cherokee', 'Jeep Grand Cherokee (WL)', 37000), ('Tesla Model 3', 'Tesla Model 3', 42500), ('Tesla Model Y', 'Tesla Model Y', 45000),
    ('Tesla Cybertruck', 'Tesla Cybertruck', 80000), ('Nissan Altima', 'Nissan Altima', 27000), ('Nissan Versa', 'Nissan Versa', 17500),
    ('Hyundai Elantra', 'Hyundai Elantra (CN7)', 22000), ('Kia Telluride', 'Kia Telluride', 36000), ('Kia Soul', 'Kia Soul', 20500),
    ('Subaru Outback', 'Subaru Outback', 29500), ('Subaru WRX', 'Subaru WRX', 33000), ('Mazda MX-5 Miata', 'Mazda MX-5 (ND)', 30000),
    ('Mazda CX-5', 'Mazda CX-5', 29500), ('Ram 1500', 'Ram pickup', 41000), ('Volkswagen Golf GTI', 'Volkswagen Golf Mk8', 33000),
    ('Volkswagen Jetta', 'Volkswagen Jetta (A7)', 22500), ('Mini Cooper', 'Mini Hatch', 29000), ('BMW 3 Series', 'BMW 3 Series (G20)', 45500),
    ('BMW M3', 'BMW M3', 76000), ('Mercedes-Benz C-Class', 'Mercedes-Benz C-Class (W206)', 48000), ('Mercedes-Benz G-Class', 'Mercedes-Benz G-Class (W465)', 148000),
    ('Audi A4', 'Audi A4 (B9)', 42000), ('Lexus RX', 'Lexus RX', 49000), ('Porsche 911', 'Porsche 911 (992)', 122000),
    ('Cadillac Escalade', 'Cadillac Escalade', 90000), ('Range Rover', 'Range Rover (L460)', 108000), ('Rolls-Royce Cullinan', 'Rolls-Royce Cullinan', 400000),
    ('Ferrari 296 GTB', 'Ferrari 296', 340000), ('Bugatti Chiron', 'Bugatti Chiron', 3000000), ('Nissan GT-R', 'Nissan GT-R', 122000),
]


def get(url, **params):
    for wait in (2, 15, 45, 90):
        time.sleep(wait)
        r = requests.get(url, params=params, headers=UA, timeout=40)
        if r.status_code != 429: r.raise_for_status(); return r
    r.raise_for_status()


def strip(h): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(h or ''))).strip()


def main():
    os.makedirs(OUT, exist_ok=True)
    pages = [p for _, p, _ in CARS]
    lead, info = {}, {}
    for i in range(0, len(pages), 40):
        part = pages[i:i + 40]
        q = get('https://en.wikipedia.org/w/api.php', action='query', prop='pageimages', piprop='name', titles='|'.join(part), redirects=1, format='json', formatversion=2).json()['query']
        back = {}
        for k in ('normalized', 'redirects'):
            for m in q.get(k, []): back[m['to']] = back.get(m['from'], m['from'])
        for pg in q['pages']:
            if pg.get('pageimage'): lead[back.get(pg['title'], pg['title'])] = pg['pageimage']
    files = sorted(set(lead.values()))
    for i in range(0, len(files), 40):
        q = get('https://commons.wikimedia.org/w/api.php', action='query', prop='imageinfo', iiprop='extmetadata|url', iiurlwidth=500, titles='|'.join('File:' + f for f in files[i:i + 40]), format='json', formatversion=2).json()['query']
        norm = {m['to']: m['from'] for m in q.get('normalized', [])}
        for pg in q['pages']:
            if pg.get('imageinfo'): info[norm.get(pg['title'], pg['title'])[5:]] = pg['imageinfo'][0]
    cars = []
    for name, page, price in CARS:
        ii = info.get(lead.get(page))
        if not ii: print('  no photo:', name); continue
        em = ii['extmetadata']; lic = strip(em.get('LicenseShortName', {}).get('value'))
        if not re.search(r'CC|Public domain|PD', lic, re.I): print('  license?', name, lic); continue
        cid = hashlib.sha1(('new:' + page).encode()).hexdigest()[:10]
        dest = os.path.join(OUT, cid + '.jpg')
        if not os.path.exists(dest):
            url = re.sub(r'^https://thumb\.wikimedia\.org/', 'https://upload.wikimedia.org/', (ii.get('thumburl') or ii['url']).split('?')[0])
            try:
                time.sleep(20)  # Wikimedia refuses quick runs of image downloads
                img = Image.open(io.BytesIO(get(url).content)).convert('RGB')
            except Exception as e:
                print('  download failed', name, str(e)[:80]); continue
            if img.width < img.height * 1.05: print('  not landscape:', name); continue
            img.save(dest, quality=84)
        artist = strip(em.get('Artist', {}).get('value'))[:70]
        cars.append({'id': cid, 'kind': 'new', 'name': name, 'year': '2025', 'price': price, 'credit': f"{artist}, {lic} · Wikimedia Commons" if artist else f"{lic} · Wikimedia Commons"})
        print('  ok', name, price, flush=True)
    with open(os.path.join(ROOT, 'everyday-cars.js'), 'w') as fh:
        fh.write("// Going Once's everyday cars: a new one's starting price (US, 2025 model year, rounded to $500) and a freely\n")
        fh.write("// licensed photo of the model. Built by tools/fetch-everyday-cars.py.\n")
        fh.write('module.exports = ' + json.dumps(cars, indent=1, ensure_ascii=False) + ';\n')
    print(len(cars), 'everyday cars written')


if __name__ == '__main__':
    main()
