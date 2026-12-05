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
    # More everyday rides, trucks, EVs, luxury and a few dream cars
    ('Honda Odyssey', 'Honda Odyssey (fifth generation North America)', 41500), ('Honda Pilot', 'Honda Pilot', 41000), ('Honda HR-V', 'Honda HR-V', 25500),
    ('Honda Ridgeline', 'Honda Ridgeline', 41000), ('Toyota Sienna', 'Toyota Sienna', 39500), ('Toyota Highlander', 'Toyota Highlander', 40000),
    ('Toyota Tundra', 'Toyota Tundra (XK70)', 41000), ('Toyota Land Cruiser', 'Toyota Land Cruiser (J250)', 57000), ('Toyota Sequoia', 'Toyota Sequoia', 63000),
    ('Ford Explorer', 'Ford Explorer (sixth generation)', 40000), ('Ford Escape', 'Ford Escape (fourth generation)', 29000), ('Ford Expedition', 'Ford Expedition', 61000),
    ('Ford Ranger', 'Ford Ranger (fourth generation)', 33000), ('Ford Mustang Mach-E', 'Ford Mustang Mach-E', 37000), ('Ford F-150 Lightning', 'Ford F-150 Lightning', 50000),
    ('Ford Super Duty', 'Ford Super Duty', 45000), ('Chevrolet Tahoe', 'Chevrolet Tahoe', 58000), ('Chevrolet Suburban', 'Chevrolet Suburban', 61000),
    ('Chevrolet Equinox', 'Chevrolet Equinox', 29000), ('Chevrolet Malibu', 'Chevrolet Malibu', 26000), ('Chevrolet Camaro', 'Chevrolet Camaro (sixth generation)', 31000),
    ('Chevrolet Colorado', 'Chevrolet Colorado', 32000), ('Chevrolet Blazer EV', 'Chevrolet Blazer EV', 45000), ('GMC Sierra', 'GMC Sierra', 39000),
    ('GMC Yukon', 'GMC Yukon', 62000), ('GMC Hummer EV', 'GMC Hummer EV', 97000), ('Dodge Challenger', 'Dodge Challenger', 33500),
    ('Dodge Charger', 'Dodge Charger (LD)', 34500), ('Dodge Durango', 'Dodge Durango', 41000), ('Chrysler Pacifica', 'Chrysler Pacifica (RU)', 41000),
    ('Jeep Gladiator', 'Jeep Gladiator (JT)', 40000), ('Jeep Compass', 'Jeep Compass', 28000), ('Ram 2500', 'Ram Heavy Duty', 46000),
    ('Nissan Rogue', 'Nissan Rogue', 29500), ('Nissan Sentra', 'Nissan Sentra', 21500), ('Nissan Frontier', 'Nissan Frontier', 32000),
    ('Nissan Leaf', 'Nissan Leaf', 29500), ('Nissan Z', 'Nissan Z (RZ34)', 43000), ('Hyundai Tucson', 'Hyundai Tucson', 29000),
    ('Hyundai Santa Fe', 'Hyundai Santa Fe', 34500), ('Hyundai Ioniq 5', 'Hyundai Ioniq 5', 43000), ('Hyundai Palisade', 'Hyundai Palisade', 38000),
    ('Hyundai Kona', 'Hyundai Kona', 25000), ('Kia Sportage', 'Kia Sportage', 28500), ('Kia Forte', 'Kia Forte', 20500),
    ('Kia EV6', 'Kia EV6', 43000), ('Kia Carnival', 'Kia Carnival', 37000), ('Kia Sorento', 'Kia Sorento', 32000),
    ('Subaru Forester', 'Subaru Forester', 30000), ('Subaru Crosstrek', 'Subaru Crosstrek', 26500), ('Subaru BRZ', 'Subaru BRZ', 31000),
    ('Mazda3', 'Mazda3', 24000), ('Mazda CX-90', 'Mazda CX-90', 38500), ('Volkswagen Atlas', 'Volkswagen Atlas', 39000),
    ('Volkswagen Tiguan', 'Volkswagen Tiguan', 29000), ('Volkswagen ID. Buzz', 'Volkswagen ID. Buzz', 60000), ('Tesla Model S', 'Tesla Model S', 80000),
    ('Tesla Model X', 'Tesla Model X', 85000), ('Rivian R1T', 'Rivian R1T', 70000), ('Rivian R1S', 'Rivian R1S', 76000),
    ('Lucid Air', 'Lucid Air', 70000), ('Polestar 2', 'Polestar 2', 50000), ('BMW X5', 'BMW X5 (G05)', 66000),
    ('BMW 5 Series', 'BMW 5 Series (G60)', 58000), ('BMW i4', 'BMW i4', 53000), ('BMW Z4', 'BMW Z4 (G29)', 54000),
    ('Mercedes-Benz E-Class', 'Mercedes-Benz E-Class (W214)', 63000), ('Mercedes-Benz S-Class', 'Mercedes-Benz S-Class (W223)', 118000), ('Mercedes-AMG GT', 'Mercedes-AMG GT', 135000),
    ('Mercedes-Benz Sprinter', 'Mercedes-Benz Sprinter', 50000), ('Audi Q5', 'Audi Q5', 45000), ('Audi R8', 'Audi R8', 160000),
    ('Audi e-tron GT', 'Audi e-tron GT', 107000), ('Lexus ES', 'Lexus ES', 43000), ('Lexus LX', 'Lexus LX', 100000),
    ('Acura MDX', 'Acura MDX', 51000), ('Acura NSX', 'Acura NSX (second generation)', 170000), ('Genesis G80', 'Genesis G80', 54000),
    ('Volvo XC90', 'Volvo XC90', 57000), ('Volvo XC40', 'Volvo XC40', 40000), ('Lincoln Navigator', 'Lincoln Navigator', 90000),
    ('Cadillac CT5', 'Cadillac CT5', 38500), ('Land Rover Defender', 'Land Rover Defender (L663)', 58000), ('Porsche Cayenne', 'Porsche Cayenne', 86000),
    ('Porsche Taycan', 'Porsche Taycan', 100000), ('Porsche Macan', 'Porsche Macan', 63000), ('Maserati MC20', 'Maserati MC20', 240000),
    ('Lamborghini Urus', 'Lamborghini Urus', 240000), ('Lamborghini Huracán', 'Lamborghini Huracán', 250000), ('Lamborghini Revuelto', 'Lamborghini Revuelto', 608000),
    ('Ferrari Roma', 'Ferrari Roma', 247000), ('Ferrari SF90 Stradale', 'Ferrari SF90 Stradale', 525000), ('Ferrari Purosangue', 'Ferrari Purosangue', 400000),
    ('McLaren 750S', 'McLaren 750S', 330000), ('McLaren Artura', 'McLaren Artura', 240000), ('Aston Martin DB12', 'Aston Martin DB12', 248000),
    ('Bentley Continental GT', 'Bentley Continental GT', 240000), ('Rolls-Royce Phantom', 'Rolls-Royce Phantom (VIII)', 470000), ('Rolls-Royce Spectre', 'Rolls-Royce Spectre', 420000),
    ('Bugatti Tourbillon', 'Bugatti Tourbillon', 4000000), ('Koenigsegg Jesko', 'Koenigsegg Jesko', 3000000), ('Pagani Utopia', 'Pagani Utopia', 2200000),
    ('Mitsubishi Outlander', 'Mitsubishi Outlander', 29000), ('Mitsubishi Mirage', 'Mitsubishi Mirage', 17000), ('Fiat 500e', 'Fiat 500 (2020)', 33000),
    ('Smart Fortwo', 'Smart Fortwo', 25000), ('Alfa Romeo Giulia', 'Alfa Romeo Giulia (952)', 46000), ('Lotus Emira', 'Lotus Emira', 100000),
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
    have = []
    try:
        src = open(os.path.join(ROOT, 'everyday-cars.js')).read()
        have = json.loads(src[src.index('['):src.rindex(']') + 1])
    except Exception: pass
    done = {c['name'] for c in have if os.path.exists(os.path.join(OUT, c['id'] + '.jpg'))}
    todo = [c for c in CARS if c[0] not in done]
    print(len(done), 'already have;', len(todo), 'to fetch', flush=True)
    pages = [p for _, p, _ in todo]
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
    cars = [c for c in have if c['name'] in done]
    def save():
        with open(os.path.join(ROOT, 'everyday-cars.js'), 'w') as fh:
            fh.write("// Going Once's everyday cars: a new one's starting price (US, 2025 model year, rounded to $500) and a freely\n")
            fh.write("// licensed photo of the model. Built by tools/fetch-everyday-cars.py.\n")
            fh.write('module.exports = ' + json.dumps(cars, indent=1, ensure_ascii=False) + ';\n')
    for name, page, price in todo:
        ii = info.get(lead.get(page))
        if not ii: print('  no photo:', name); continue
        em = ii['extmetadata']; lic = strip(em.get('LicenseShortName', {}).get('value'))
        if not re.search(r'CC|Public domain|PD', lic, re.I): print('  license?', name, lic); continue
        cid = hashlib.sha1(('new:' + page).encode()).hexdigest()[:10]
        dest = os.path.join(OUT, cid + '.jpg')
        if not os.path.exists(dest):
            url = re.sub(r'^https://thumb\.wikimedia\.org/', 'https://upload.wikimedia.org/', (ii.get('thumburl') or ii['url']).split('?')[0])
            try:
                time.sleep(6)  # Wikimedia refuses quick runs of image downloads
                img = Image.open(io.BytesIO(get(url).content)).convert('RGB')
            except Exception as e:
                print('  download failed', name, str(e)[:80]); continue
            if img.width < img.height * 1.05: print('  not landscape:', name); continue
            if img.width > 640: img = img.resize((640, round(img.height * 640 / img.width)))
            img.save(dest, quality=84)
        artist = strip(em.get('Artist', {}).get('value'))[:70]
        cars.append({'id': cid, 'kind': 'new', 'name': name, 'year': '2025', 'price': price, 'credit': f"{artist}, {lic} · Wikimedia Commons" if artist else f"{lic} · Wikimedia Commons"})
        print('  ok', name, price, flush=True)
        save()  # as we go, so a slow run can be stopped and picked up later
    save()
    print(len(cars), 'everyday cars written')


if __name__ == '__main__':
    main()
