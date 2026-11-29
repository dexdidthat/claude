"""Build Face Mash's whole set of merges: same-complexion pairs only, each one genuinely half and half.

  python tools/make-mash-set.py <models folder> <source photo folder>
  (the same folders as make-ai-merges.py; TARGET=250 merges by default)

What makes a pair: two people whose complexions are the same or next to each other on the 1–6 scale in
tools/merge-skin.json (mixing very different skin tones never looks like a real person), each person in
roughly the same number of merges, never the same two people twice.

What makes a merge good enough to keep (the "balance gate"): a face-recognition model (InsightFace)
measures how much the painted face looks like each star. Both likenesses must be strong and within
0.08 of each other, so it's never mostly one person. Each pair is painted starting from one star's head,
and if it leans, from the other star's head too; the AI is steered toward whoever is missing on every
try. Pairs that still lean are dropped, and the next pair is tried instead.

Merges already made that pass the same rules (from public/faces/morphs/balance.json) are kept as they are.
Work is saved as it goes (public/faces/next/), so it can be stopped and resumed; when the target is
reached the new set replaces public/faces/merges and merges.json in one go.
"""
import os, sys, json, random, shutil, importlib.util, hashlib
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('ai', os.path.join(HERE, 'make-ai-merges.py'))
ai = importlib.util.module_from_spec(spec); spec.loader.exec_module(ai)  # loads the models
mm, ROOT = ai.mm, ai.ROOT
FACES = os.path.join(ROOT, 'public/faces')
NEXT = os.path.join(FACES, os.environ.get('MASH_NEXT', 'next'))  # where work in progress is saved
TARGET = int(os.environ.get('TARGET', '250'))
GATE, FLOOR = 0.08, 0.22          # max lean, min likeness to each star
TRIES = int(os.environ.get('TRIES', '4'))  # paintings per starting head

PEOPLE = ai.PEOPLE
SKIN = ai.SKIN
SKIP = set(json.load(open(os.path.join(HERE, 'merge-skip.json'))))
CREDITS = json.load(open(os.path.join(ROOT, '.face-cache.json')))
WOMEN = set(SKIN.get('_women', []))
usable = [i for i, p in enumerate(PEOPLE) if p['wiki'] not in SKIP and p['wiki'] in CREDITS and isinstance(SKIN.get(p['wiki']), (int, float))
          and any(os.path.exists(os.path.join(ai.SRC, f"src-{p['wiki']}{e}")) for e in ('.img', '.jpg', '.png'))]
tone = lambda i: SKIN[PEOPLE[i]['wiki']]
same_complexion = lambda a, b: abs(tone(a) - tone(b)) <= 1
short = lambda s: hashlib.sha1(s.encode()).hexdigest()[:10]

os.makedirs(NEXT, exist_ok=True)
STATE = os.path.join(NEXT, 'state.json')
state = json.load(open(STATE)) if os.path.exists(STATE) else {'kept': [], 'made': [], 'tried': []}
save = lambda: json.dump(state, open(STATE, 'w'), indent=1)

# 1. Keep the existing merges that already pass
if not state['kept'] and not state['made'] and ai.STYLE != 'studio':  # a studio rebuild starts fresh
    old = json.load(open(os.path.join(FACES, 'merges.json')))
    bal = {b['file']: b for b in json.load(open(os.path.join(FACES, 'morphs/balance.json')))} if os.path.exists(os.path.join(FACES, 'morphs/balance.json')) else {}
    for m in old:
        a, b = (p['index'] for p in m['people'])
        x = bal.get(m['file'])
        if a in usable and b in usable and same_complexion(a, b) and x and abs(x['like'][0] - x['like'][1]) <= GATE and min(x['like']) >= FLOOR:
            shutil.copy(os.path.join(FACES, 'merges', m['file']), os.path.join(NEXT, 'k-' + m['file']))
            state['kept'].append({'src': 'k-' + m['file'], 'pair': [a, b], 'like': x['like']})
    save()
    print(f"kept {len(state['kept'])} of {len(old)} existing merges", flush=True)

def done_pairs(): return {tuple(sorted(x['pair'])) for x in state['kept'] + state['made']} | {tuple(sorted(p)) for p in state['tried']}
def count(i): return sum(i in x['pair'] for x in state['kept'] + state['made'])

# 2. Candidate pairs: same complexion, people who've been used least go first
def next_pair(rng):
    done = done_pairs()
    order = sorted(usable, key=lambda i: (count(i), rng.random()))
    for a in order:
        partners = [b for b in usable if b != a and same_complexion(a, b) and tuple(sorted((a, b))) not in done]
        if partners:
            partners.sort(key=lambda b: (count(b), rng.random()))
            return a, partners[0]
    return None

# 3. Paint one pair; returns (image, likeness of a, likeness of b) or None if it never balances
def paint_pair(a, b, seed):
    wa, wb = PEOPLE[a]['wiki'], PEOPLE[b]['wiki']
    (A, pa), (B, pb) = ai.load(wa), ai.load(wb)
    if pa is None or pb is None: return None
    fA, fB = ai.face_of(A), ai.face_of(B)
    if fA is None or fB is None: return None
    eA, eB = fA.normed_embedding, fB.normed_embedding
    sexes = {'F' if w in WOMEN else 'M' for w in (wa, wb)}
    who = ai.describe([wa, wb], 'man' if sexes == {'M'} else 'woman' if sexes == {'F'} else 'androgynous person')
    best = None
    for head in ('a', 'b'):
        # The picture starts from one star's real head (hair, lighting, backdrop) with the face blended 50/50
        base = mm.merge(A, pa, B, pb) if head == 'a' else mm.merge(B, pb, A, pa)
        if base is None: base = ai.relaxed_merge(A, pa, B, pb) if head == 'a' else ai.relaxed_merge(B, pb, A, pa)
        if base is None: continue
        init = Image.fromarray(cv2.cvtColor(base, cv2.COLOR_BGR2RGB))
        # The starting head pulls the result toward its owner, so lean the identity the other way from the start
        w = 0.42 if head == 'a' else 0.58  # weight on star a
        for k in range(TRIES):
            emb = w * eA + (1 - w) * eB; emb = emb / np.linalg.norm(emb)
            img = ai.paint(init, emb, who, seed + k * 13 + (0 if head == 'a' else 101))
            f = ai.face_of(cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR))
            if f is None: continue
            sa, sb = ai.cos(f.normed_embedding, eA), ai.cos(f.normed_embedding, eB)
            score = min(sa, sb) - 0.6 * abs(sa - sb)
            print(f'    head {head} try {k} w={w:.2f}  {wa} {sa:.2f}  {wb} {sb:.2f}', flush=True)
            if best is None or score > best[0]: best = (score, img, sa, sb, base)
            if abs(sa - sb) <= GATE and min(sa, sb) >= FLOOR: return ai.match_skin(img, base), sa, sb
            # Steer toward whoever is missing, harder the more it leans
            w = float(np.clip(w + np.clip((sb - sa) * 1.4, -0.16, 0.16), 0.15, 0.85))
    return None

rng = random.Random(11)
n = 0
while len(state['kept']) + len(state['made']) < TARGET:
    pair = next_pair(rng)
    if pair is None: print('no more same-complexion pairs', flush=True); break
    a, b = pair
    if rng.random() < 0.5: a, b = b, a
    n += 1
    print(f"[{len(state['kept']) + len(state['made'])}/{TARGET}] {PEOPLE[a]['name']} + {PEOPLE[b]['name']} (tones {tone(a)}, {tone(b)})", flush=True)
    res = paint_pair(a, b, 5000 + n * 31)
    if res is None:
        state['tried'].append([a, b]); save()
        print('  dropped: never balanced', flush=True)
        continue
    img, sa, sb = res
    # A fresh file name (merges taken out by hand leave gaps, so don't just count)
    used = {int(x['src'][2:5]) for x in state['made'] if x['src'].startswith('n-')} | {int(f[2:5]) for f in os.listdir(NEXT) if f.startswith('n-')}
    name = f'n-{max(used, default=-1) + 1:03d}.jpg'
    img.resize((448, 448), Image.LANCZOS).save(os.path.join(NEXT, name), quality=90)
    state['made'].append({'src': name, 'pair': [a, b], 'like': [round(sa, 3), round(sb, 3)]}); save()
    print(f'  kept {name}: {sa:.2f} / {sb:.2f}', flush=True)

# 4. Swap the new set in: shuffled so pairs don't come in order, renumbered m000…
items = state['kept'] + state['made']
random.Random(3).shuffle(items)
out_dir = os.path.join(FACES, 'merges.new'); shutil.rmtree(out_dir, ignore_errors=True); os.makedirs(out_dir)
merges = []
for k, x in enumerate(items):
    file = f'm{k:03d}.jpg'
    shutil.copy(os.path.join(NEXT, x['src']), os.path.join(out_dir, file))
    for i in x['pair']:
        dest = os.path.join(FACES, 'people', short(PEOPLE[i]['wiki']) + '.jpg')
        if not os.path.exists(dest):
            img, _ = ai.load(PEOPLE[i]['wiki'])
            cv2.imwrite(dest, cv2.resize(img, (320, 320), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 82])
    merges.append({'file': file, 'people': [{'index': i, 'face': short(PEOPLE[i]['wiki']) + '.jpg', 'credit': CREDITS[PEOPLE[i]['wiki']]['credit']} for i in x['pair']]})
shutil.rmtree(os.path.join(FACES, 'merges'))
os.rename(out_dir, os.path.join(FACES, 'merges'))
json.dump(merges, open(os.path.join(FACES, 'merges.json'), 'w'), indent=0)
print(f"done: {len(merges)} merges ({len(state['kept'])} kept, {len(state['made'])} new, {len(state['tried'])} pairs dropped)", flush=True)
