"""Build Going Once's non-car lots: famous things that sold at auction (paintings, dinosaurs, stamps,
coins, jewels, guitars, documents...). Each sale is checked against its Wikipedia article (the price
must appear there, or the item is skipped) and gets the article's freely licensed lead photo.

    python tools/fetch-lots.py        (needs: requests, Pillow)

Writes lots.js and public/cars/<id>.jpg (the same folder as the car photos).
"""
import json, os, re, hashlib, io, html, time
import requests
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('LOTS_OUT') or os.path.join(ROOT, 'public', 'cars')
UA = {'User-Agent': 'AnswersPartyGame/1.0 (https://github.com/dexdidthat/claude)'}  # the same as wiki.js
API = 'https://en.wikipedia.org/w/api.php'

# (Wikipedia article, what to call it, what it is, made, sold, auction house, price in US dollars incl. premium,
#  a pattern that must appear in the article's text, so the price is the article's and not a guess)
LOTS = [
    ('Salvator Mundi (Leonardo)', 'Salvator Mundi, by Leonardo da Vinci', 'painting', 'c. 1500', 2017, "Christie's", 450312500, r'450\.3'),
    ('Nu couché (Modigliani)', 'Nu couché, by Amedeo Modigliani', 'painting', '1917', 2015, "Christie's", 170405000, r'170\.4'),
    ('The Scream', 'The Scream (pastel), by Edvard Munch', 'painting', '1895', 2012, "Sotheby's", 119922500, r'119\.9'),
    ('Portrait of Dr. Gachet', 'Portrait of Dr. Gachet, by Vincent van Gogh', 'painting', '1890', 1990, "Christie's", 82500000, r'82\.5'),
    ('Bal du moulin de la Galette', 'Bal du moulin de la Galette, by Renoir', 'painting', '1876', 1990, "Sotheby's", 78100000, r'78\.1|78\.0|78 million'),
    ('Les Poseuses', 'Les Poseuses (small version), by Georges Seurat', 'painting', '1888', 2022, "Christie's", 149240000, r'149\.2'),
    ('Lady with a Fan (Klimt)', 'Lady with a Fan, by Gustav Klimt', 'painting', '1918', 2023, "Sotheby's", 108400000, r'108\.4|85\.3'),
    ('Portrait of Fräulein Lieser', 'Portrait of Fräulein Lieser, by Gustav Klimt', 'painting', '1917', 2024, 'Im Kinsky', 32000000, r'30 million|35 million|32 million'),
    ('Massacre of the Innocents (Rubens, Toronto)', 'Massacre of the Innocents, by Peter Paul Rubens', 'painting', 'c. 1611', 2002, "Sotheby's", 76700000, r'49\.5|76\.7'),
    ('Stan (dinosaur)', 'Stan, a Tyrannosaurus rex skeleton', 'fossil', '67 million years old', 2020, "Christie's", 31800000, r'31\.8'),
    ('Apex (dinosaur)', 'Apex, a Stegosaurus skeleton', 'fossil', '150 million years old', 2024, "Sotheby's", 44600000, r'44\.6'),
    ('Sue (dinosaur)', 'Sue, a Tyrannosaurus rex skeleton', 'fossil', '67 million years old', 1997, "Sotheby's", 8360000, r'8\.36|8\.4 million'),
    ('Big John (dinosaur)', 'Big John, a Triceratops skeleton', 'fossil', '66 million years old', 2021, 'Drouot', 7740000, r'6\.65|7\.7'),
    ('Codex Leicester', 'The Codex Leicester, Leonardo da Vinci\'s notebook', 'book', 'c. 1510', 1994, "Christie's", 30800000, r'30\.8'),
    ('Codex Sassoon', 'The Codex Sassoon, an ancient Hebrew Bible', 'book', 'c. 900', 2023, "Sotheby's", 38100000, r'38\.1'),
    ('Ruby slippers', "Dorothy's ruby slippers from The Wizard of Oz", 'movie prop', '1939', 2024, 'Heritage Auctions', 32500000, r'32\.5'),
    ('1933 double eagle', 'A 1933 Double Eagle $20 gold coin', 'coin', '1933', 2021, "Sotheby's", 18900000, r'18\.9'),
    ('British Guiana 1c magenta', 'The British Guiana 1c magenta stamp', 'stamp', '1856', 2014, "Sotheby's", 9480000, r'9\.48'),
    ('Inverted Jenny', 'An Inverted Jenny stamp', 'stamp', '1918', 2023, 'Siegel Auction Galleries', 2000000, r'2 million|2\.0 million|\$2,000,000'),
    ('Rothschild Fabergé egg', 'The Rothschild Fabergé egg', 'jewel', '1902', 2007, "Christie's", 18500000, r'8\.98|18\.5'),
    ('Apple I', 'An Apple I computer', 'gadget', '1976', 2014, 'Bonhams', 905000, r'905,000'),
    ('Birkin bag', "Jane Birkin's own original Birkin bag", 'fashion', '1985', 2025, "Sotheby's", 10100000, r'8\.6 million|10\.1 million'),
    ('Blackie (guitar)', 'Blackie, Eric Clapton\'s Fender Stratocaster', 'guitar', '1970s', 2004, "Christie's", 959500, r'959,500'),
    ('The Black Strat', "The Black Strat, David Gilmour's guitar", 'guitar', '1969', 2019, "Christie's", 3975000, r'3,975,000|3\.975'),
    ('Pink Star (diamond)', 'The Pink Star, a 59.6-carat pink diamond', 'jewel', 'mined 1999', 2017, "Sotheby's", 71200000, r'71\.2'),
    ('Oppenheimer Blue', 'The Oppenheimer Blue diamond', 'jewel', 'mined in South Africa', 2016, "Christie's", 57500000, r'57\.5'),
    ('Magna Carta', 'A 1297 copy of the Magna Carta', 'document', '1297', 2007, "Sotheby's", 21300000, r'21\.3'),
    ('Guennol Lioness', 'The Guennol Lioness, an ancient carved figure', 'artifact', 'c. 3000 BC', 2007, "Sotheby's", 57200000, r'57\.2|57\.1'),
    ("John Lennon's psychedelic Rolls-Royce", "John Lennon's psychedelic Rolls-Royce", 'car', '1965', 1985, "Sotheby's", 2299000, r'2,299,000|2\.29'),
    ("Babe Ruth's called shot", "Babe Ruth's 'called shot' jersey", 'sports', '1932', 2024, 'Heritage Auctions', 24120000, r'24\.12'),
    ('Macallan 1926', 'A bottle of 1926 Macallan whisky', 'drink', '1926', 2023, "Sotheby's", 2700000, r'2\.7 million|2\.1 million'),
]


def get(url, **params):
    for wait in (int(os.environ.get('LOTS_PAUSE', 4)), 60, 180, 420):
        time.sleep(wait)
        r = requests.get(url, params=params, headers=UA, timeout=40)
        if r.status_code != 429: r.raise_for_status(); return r
    r.raise_for_status()


def strip(h): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(h or ''))).strip()


def main():
    os.makedirs(OUT, exist_ok=True)
    lots, have = [], {}
    try:
        src = open(os.environ.get('LOTS_JS') or os.path.join(ROOT, 'lots.js')).read(); have = {l['id']: l for l in json.loads(src[src.index('['):src.rindex(']') + 1])}
    except Exception: pass
    for page, name, kind, made, sold, house, price, check in LOTS:
        if not price: continue
        lid = hashlib.sha1(('lot:' + page).encode()).hexdigest()[:10]
        if lid in have and os.path.exists(os.path.join(OUT, lid + '.jpg')): lots.append(have[lid]); continue  # done on an earlier run
        try:
            # the article's text (to confirm the price) and its lead image, in one call
            pg = get(API, action='query', prop='revisions|pageimages', rvprop='content', rvslots='main', piprop='name', titles=page, redirects=1, format='json', formatversion=2).json()['query']['pages'][0]
            text = pg['revisions'][0]['slots']['main']['content']
        except Exception as e:
            print('  no article:', page, str(e)[:60]); continue
        if not re.search(check, text): print('  price not confirmed:', page); continue
        f = pg.get('pageimage')
        if not f: print('  no photo:', page); continue
        try: ii = get('https://commons.wikimedia.org/w/api.php', action='query', prop='imageinfo', iiprop='extmetadata|url', iiurlwidth=640, titles='File:' + f, format='json', formatversion=2).json()['query']['pages'][0].get('imageinfo')
        except Exception as e: print('  commons failed:', page, str(e)[:60]); continue
        if not ii: print('  photo not on Commons (not free):', page); continue
        ii = ii[0]; em = ii['extmetadata']; lic = strip(em.get('LicenseShortName', {}).get('value'))
        if not re.search(r'CC|Public domain|PD', lic, re.I): print('  license?', page, lic); continue
        dest = os.path.join(OUT, lid + '.jpg')
        if not os.path.exists(dest):
            try:
                time.sleep(6)
                img = Image.open(io.BytesIO(get((ii.get('thumburl') or ii['url']).split('?')[0]).content)).convert('RGB')
            except Exception as e:
                print('  download failed', page, str(e)[:80]); continue
            img.thumbnail((640, 640)); img.save(dest, quality=84)
        artist = strip(em.get('Artist', {}).get('value'))[:70]
        lots.append({'id': lid, 'kind': 'item', 'type': kind, 'name': name, 'year': made, 'sold': sold, 'auction': house, 'price': price,
                     'credit': f"{artist}, {lic} · Wikimedia Commons" if artist else f"{lic} · Wikimedia Commons"})
        print('  ok', name, price, flush=True)
        save(lots)
    save(lots)
    print(len(lots), 'lots written')


def save(lots):
    with open(os.environ.get('LOTS_JS') or os.path.join(ROOT, 'lots.js'), 'w') as fh:
        fh.write("// Going Once's other lots: famous things sold at auction (price checked against each item's Wikipedia\n")
        fh.write("// article, US dollars incl. buyer's premium), with a freely licensed photo. Built by tools/fetch-lots.py.\n")
        fh.write('module.exports = ' + json.dumps(lots, indent=1, ensure_ascii=False) + ';\n')


if __name__ == '__main__':
    main()
