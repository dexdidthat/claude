"""Make Face Mash's merged faces ahead of time.

For every pair, both photos are lined up by the eyes, ~480 face points are found on each
(MediaPipe Face Landmarker, free and offline), both faces are warped into the shape halfway
between them, skin tones are matched, and the merged face is blended into one person's head.
The results go to public/faces/: merges/*.jpg (what players guess), people/*.jpg (each original
face, shown at the reveal) and merges.json (who is in each one, with photo credits).

  python -m venv tts && tts/bin/pip install mediapipe opencv-python-headless numpy
  (download face_landmarker.task from storage.googleapis.com/mediapipe-models/face_landmarker/)
  tts/bin/python tools/make-merges.py <face_landmarker.task> <folder of photos named src-<wiki title>.img>

Photos come from each person's Wikipedia page (see wiki.js); SKIP lists people whose photo
doesn't merge well (a microphone, glasses, a hand or a turned head in the way).
"""
import sys, os, json, random, hashlib, subprocess, numpy as np, cv2
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'faces')
S = 512
SKIP = set(json.load(open(os.path.join(os.path.dirname(__file__), 'merge-skip.json')))) if os.path.exists(os.path.join(os.path.dirname(__file__), 'merge-skip.json')) else set()
APPEARANCES = 12  # how many merges each person shows up in

det = None
def landmarks(img):
    r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB)))
    if not r.face_landmarks: return None
    h, w = img.shape[:2]
    return np.array([[p.x * w, p.y * h] for p in r.face_landmarks[0]], np.float32)

def normalize(img):
    """Rotate, scale and crop so the eyes land in the same place on a 512×512 square."""
    pts = landmarks(img)
    if pts is None: return None, None
    le, re_ = pts[468:473].mean(0), pts[473:478].mean(0)
    src = np.float32([le, re_]); dst = np.float32([[S * 0.39, S * 0.42], [S * 0.61, S * 0.42]])
    d0, d1 = src[1] - src[0], dst[1] - dst[0]
    sc = np.linalg.norm(d1) / np.linalg.norm(d0); ang = np.arctan2(d1[1], d1[0]) - np.arctan2(d0[1], d0[0])
    c, s = sc * np.cos(ang), sc * np.sin(ang)
    M = np.float32([[c, -s, 0], [s, c, 0]]); M[:, 2] = dst[0] - M[:, :2] @ src[0]
    out = cv2.warpAffine(img, M, (S, S), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    return out, landmarks(out)

def border():
    e = S - 1
    return np.float32([[0, 0], [S / 2, 0], [e, 0], [e, S / 2], [e, e], [S / 2, e], [0, e], [0, S / 2]])

def warp_tri(src, dst_img, t1, t2):
    r1, r2 = cv2.boundingRect(np.float32([t1])), cv2.boundingRect(np.float32([t2]))
    t1o = [(p[0] - r1[0], p[1] - r1[1]) for p in t1]; t2o = [(p[0] - r2[0], p[1] - r2[1]) for p in t2]
    crop = src[r1[1]:r1[1] + r1[3], r1[0]:r1[0] + r1[2]]
    if crop.size == 0 or r2[2] == 0 or r2[3] == 0: return
    M = cv2.getAffineTransform(np.float32(t1o), np.float32(t2o))
    w = cv2.warpAffine(crop, M, (r2[2], r2[3]), None, cv2.INTER_LINEAR, cv2.BORDER_REFLECT_101)
    mask = np.zeros((r2[3], r2[2], 3), np.float32); cv2.fillConvexPoly(mask, np.int32(t2o), (1, 1, 1), 16, 0)
    roi = dst_img[r2[1]:r2[1] + r2[3], r2[0]:r2[0] + r2[2]]
    if roi.shape != mask.shape: return
    roi[:] = roi * (1 - mask) + w * mask

def warp_to(img, pts, target, tris):
    out = img.astype(np.float32).copy(); src = img.astype(np.float32)
    for a, b, c in tris: warp_tri(src, out, [pts[a], pts[b], pts[c]], [target[a], target[b], target[c]])
    return out

OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
KEY = sorted(set(OVAL + list(range(0, 468, 4)) + [33, 133, 362, 263, 61, 291, 1, 4, 168, 468, 473]))
KEY = OVAL + [k for k in KEY if k not in OVAL]
def sparse(pts): return pts[KEY]
def yaw(pts):
    eyes = (pts[33] + pts[263]) / 2
    return (pts[1][0] - eyes[0]) / max(1.0, abs(pts[263][0] - pts[33][0]))
HULL = None
def with_rings(pts):
    global HULL
    if HULL is None:
        h = cv2.convexHull(pts[:len(OVAL)], returnPoints=False).reshape(-1)
        HULL = h[np.linspace(0, len(h) - 1, 16).astype(int)]
    c = pts[:len(OVAL)].mean(0)
    ring = lambda k: np.clip(c + (pts[HULL] - c) * k, 1, S - 2)
    return np.vstack([pts, ring(1.25), ring(1.6), border()])

def folds(src, dst, tris):
    # How many triangles flip over when warped: a sign the faces don't line up
    n = 0
    for a, b, c in tris:
        u, v, w, z = src[b] - src[a], src[c] - src[a], dst[b] - dst[a], dst[c] - dst[a]; s1 = u[0] * v[1] - u[1] * v[0]; s2 = w[0] * z[1] - w[1] * z[0]
        if s1 * s2 < 0: n += 1
    return n

def merge(A, pa, B, pb):
    # Face the same way: mirror B if the heads are turned in opposite directions
    if yaw(pa) * yaw(pb) < 0 and abs(yaw(pa) - yaw(pb)) > 0.08:
        B = cv2.flip(B, 1); pb = landmarks(B)
        if pb is None: return None
    if abs(yaw(pa) - yaw(pb)) > 0.35: return None  # too different to merge cleanly
    pa, pb = with_rings(sparse(pa)), with_rings(sparse(pb))
    avg = (pa + pb) / 2
    sub = cv2.Subdiv2D((0, 0, S, S))
    for p in avg: sub.insert((float(min(S - 1, max(0, p[0]))), float(min(S - 1, max(0, p[1])))))
    tris = []
    for t in sub.getTriangleList():
        ids = [int(np.argmin(np.sum((avg - [t[2 * k], t[2 * k + 1]]) ** 2, 1))) for k in range(3)]
        if len(set(ids)) == 3: tris.append(ids)
    if folds(pa, avg, tris) + folds(pb, avg, tris) > 3: return None
    wa, wb = warp_to(A, pa, avg, tris), warp_to(B, pb, avg, tris)
    hull = cv2.convexHull(np.int32(avg[:len(OVAL)]))
    mask = np.zeros((S, S), np.uint8); cv2.fillConvexPoly(mask, hull, 255)
    for ch in range(3):
        ma, sa = cv2.meanStdDev(wa[:, :, ch], mask=mask); mb, sb = cv2.meanStdDev(wb[:, :, ch], mask=mask)
        mid = (ma[0][0] + mb[0][0]) / 2
        wb[:, :, ch] = (wb[:, :, ch] - mb[0][0]) * (sa[0][0] / max(1e-3, sb[0][0])) + mid
        wa[:, :, ch] = wa[:, :, ch] - ma[0][0] + mid
    face = (wa + wb) / 2
    soft = cv2.GaussianBlur(cv2.erode(mask, np.ones((15, 15), np.uint8)), (41, 41), 0).astype(np.float32)[:, :, None] / 255
    return np.clip(face * soft + wa * (1 - soft), 0, 255).astype(np.uint8)

def short(s): return hashlib.sha1(s.encode()).hexdigest()[:10]

def main(model, photos):
    global det
    det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=model), num_faces=1))
    people = json.loads(subprocess.check_output(['node', '-e', "console.log(JSON.stringify(require('./people')))"], cwd=ROOT))
    credits = json.load(open(os.path.join(ROOT, '.face-cache.json')))
    os.makedirs(os.path.join(OUT, 'merges'), exist_ok=True); os.makedirs(os.path.join(OUT, 'people'), exist_ok=True)
    faces = {}
    for i, p in enumerate(people):
        f = os.path.join(photos, f"src-{p['wiki']}.img")
        if p['wiki'] in SKIP or not os.path.exists(f) or p['wiki'] not in credits: continue
        raw = cv2.imread(f)
        if raw is None: print('unreadable photo:', p['name']); continue
        img, pts = normalize(raw)
        if pts is None: print('no face:', p['name']); continue
        faces[i] = (img, pts)
        cv2.imwrite(os.path.join(OUT, 'people', short(p['wiki']) + '.jpg'), cv2.resize(img, (320, 320), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 82])
    # Pairs: every person shows up APPEARANCES times, never twice with the same partner
    rng = random.Random(7)
    ids, pairs, seen = list(faces), [], set()
    for _ in range(APPEARANCES):
        rng.shuffle(ids)
        for k in range(0, len(ids) - 1, 2):
            a, b = sorted((ids[k], ids[k + 1]))
            if (a, b) not in seen: seen.add((a, b)); pairs.append((a, b))
    out, skipped = [], 0
    for n, (a, b) in enumerate(pairs):
        if len(out) >= 140: break
        if rng.random() < 0.5: a, b = b, a  # whose head and hair the merge keeps
        img = merge(faces[a][0], faces[a][1], faces[b][0], faces[b][1])
        if img is None: img = merge(faces[b][0], faces[b][1], faces[a][0], faces[a][1]); a, b = b, a
        if img is None: skipped += 1; continue
        file = f'm{len(out):03d}.jpg'
        cv2.imwrite(os.path.join(OUT, 'merges', file), cv2.resize(img, (448, 448), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 84])
        out.append({'file': file, 'people': [
            {'index': i, 'face': short(people[i]['wiki']) + '.jpg', 'credit': credits[people[i]['wiki']]['credit']} for i in (a, b)]})
    json.dump(out, open(os.path.join(OUT, 'merges.json'), 'w'), indent=0)
    print(f'{len(faces)} people, {len(out)} merges, {skipped} pairs skipped as they would not merge cleanly')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
