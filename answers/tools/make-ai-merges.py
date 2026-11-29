"""Make Face Mash's merged faces: one new, photoreal person who is genuinely half of each star.

How it works:
  1. A balanced starting picture. Both photos are lined up and warped (MediaPipe's ~480 face points)
     into the shape halfway between the two faces: the whole head, not just the inner face, so jaw,
     brow, nose, lips and face width are all in-between. Both are shifted to the skin tone halfway
     between them, then mixed 50/50.
  2. An AI repaint. A face-recognition model (InsightFace) reads each star's face as an "identity"
     (512 numbers). A photoreal image model (Stable Diffusion 1.5, Realistic Vision) repaints the
     starting picture into one clean portrait, steered toward a mix of the two identities by
     IP-Adapter FaceID. It repaints most of the picture, so it paints a new person rather than
     tidying up a photo of one of them.
  3. A balance check. The face-recognition model measures how much the result looks like each star.
     If it leans toward one, the mix is shifted toward the other and it's painted again; the most
     balanced result that still looks like both is kept.
All of it is free and runs on an ordinary computer (no graphics card), about a minute a face.

  python tools/make-ai-merges.py <models folder> <source photo folder> [merge numbers…]
  models folder: rv51/ (SG161222/Realistic_Vision_V5.1_noVAE), vae/ (stabilityai/sd-vae-ft-mse),
    faceid/ (h94/IP-Adapter-FaceID: ip-adapter-faceid_sd15.bin + _lora.safetensors), face_landmarker.task
  photos: src-<wiki title>.img (see wiki.js / .face-cache.json)
Writes public/faces/merges/mNNN.jpg (and the starting picture to public/faces/morphs/, not committed).
Environment: STRENGTH (how much the AI repaints, 0.62), ID_SCALE (how hard it steers to the mix, 0.85),
TRIES (paintings per face, 3), OUTDIR.
"""
import json, os, sys, glob, importlib.util, subprocess
import numpy as np, cv2, torch
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MODELS, SRC = sys.argv[1], sys.argv[2]
ONLY = [int(x) for x in sys.argv[3:] if x.isdigit()]
MERGES = json.load(open(os.path.join(ROOT, 'public/faces/merges.json')))
PEOPLE = json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require("./people.js")))'], cwd=ROOT))
STRENGTH = float(os.environ.get('STRENGTH', '0.42'))
STYLE = os.environ.get('STYLE', '')  # 'studio': repaint the whole picture as a studio portrait
ID_SCALE = float(os.environ.get('ID_SCALE', '0.85'))
TRIES = int(os.environ.get('TRIES', '3'))
STEPS = int(os.environ.get('STEPS', '30'))
OUTDIR = os.environ.get('OUTDIR', os.path.join(ROOT, 'public/faces/merges'))
MORPHS = os.path.join(ROOT, 'public/faces/morphs')
torch.set_num_threads(os.cpu_count())

# The landmark tools from make-merges.py (alignment, shape-averaging warp)
spec = importlib.util.spec_from_file_location('mm', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-merges.py'))
mm = importlib.util.module_from_spec(spec); spec.loader.exec_module(mm)
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
mm.det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=os.path.join(MODELS, 'face_landmarker.task')), num_faces=1))
S = mm.S

def load(wiki):
    path = glob.glob(os.path.join(SRC, f'src-{wiki}.*'))[0]
    img = cv2.imread(path)
    if img is None: img = cv2.cvtColor(np.array(Image.open(path).convert('RGB')), cv2.COLOR_RGB2BGR)
    return mm.normalize(img)

def balanced_morph(A, pa, B, pb):
    """Both whole heads warped to the in-between shape, matched to the in-between skin tone, mixed 50/50."""
    if mm.yaw(pa) * mm.yaw(pb) < 0 and abs(mm.yaw(pa) - mm.yaw(pb)) > 0.08:
        B = cv2.flip(B, 1); pb = mm.landmarks(B)
        if pb is None: return None
    pa, pb = mm.with_rings(mm.sparse(pa)), mm.with_rings(mm.sparse(pb))
    avg = (pa + pb) / 2
    sub = cv2.Subdiv2D((0, 0, S, S))
    for p in avg: sub.insert((float(min(S - 1, max(0, p[0]))), float(min(S - 1, max(0, p[1])))))
    tris = []
    for t in sub.getTriangleList():
        ids = [int(np.argmin(np.sum((avg - [t[2 * k], t[2 * k + 1]]) ** 2, 1))) for k in range(3)]
        if len(set(ids)) == 3: tris.append(ids)
    wa, wb = mm.warp_to(A, pa, avg, tris), mm.warp_to(B, pb, avg, tris)
    hull = cv2.convexHull(np.int32(avg[:len(mm.OVAL)]))
    mask = np.zeros((S, S), np.uint8); cv2.fillConvexPoly(mask, hull, 255)
    # Skin tone: measure each face in Lab colour, move both to the midpoint (lightness, warmth, everything)
    la, lb = cv2.cvtColor(np.clip(wa, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32), cv2.cvtColor(np.clip(wb, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    for ch in range(3):
        ma, sa = cv2.meanStdDev(la[:, :, ch], mask=mask); mb, sb = cv2.meanStdDev(lb[:, :, ch], mask=mask)
        mid, sd = (ma[0][0] + mb[0][0]) / 2, (sa[0][0] + sb[0][0]) / 2
        la[:, :, ch] = (la[:, :, ch] - ma[0][0]) * (sd / max(1e-3, sa[0][0])) + mid
        lb[:, :, ch] = (lb[:, :, ch] - mb[0][0]) * (sd / max(1e-3, sb[0][0])) + mid
    wa = cv2.cvtColor(np.clip(la, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    wb = cv2.cvtColor(np.clip(lb, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    out = (wa + wb) / 2
    # A plain dark backdrop outside the head, so the AI isn't distracted by two different backgrounds
    head = np.zeros((S, S), np.uint8)
    c = avg[:len(mm.OVAL)].mean(0)
    cv2.fillConvexPoly(head, cv2.convexHull(np.int32(c + (avg[:len(mm.OVAL)] - c) * np.float32([1.5, 1.62]))), 255)
    head = cv2.GaussianBlur(head, (61, 61), 0).astype(np.float32)[:, :, None] / 255
    bg = np.full_like(out, 0); bg[:] = (34, 30, 30)
    return np.clip(out * head + bg * (1 - head), 0, 255).astype(np.uint8)

def relaxed_merge(A, pa, B, pb):
    """make-merges.py's real-photo merge without its strict checks on head angle and folds, for
    pairs whose photos are turned differently (the AI repaint smooths over small misalignments)."""
    old_folds, old_yaw = mm.folds, mm.yaw
    try:
        mm.folds = lambda *a: 0
        mm.yaw = lambda pts: 0.0
        return mm.merge(A, pa, B, pb)
    finally:
        mm.folds, mm.yaw = old_folds, old_yaw

from insightface.app import FaceAnalysis
fa = FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])
fa.prepare(ctx_id=-1, det_size=(640, 640))
def face_of(bgr):
    # Pad first: the detector misses faces that fill the whole frame
    h, w = bgr.shape[:2]
    bgr = cv2.copyMakeBorder(bgr, h // 3, h // 3, w // 3, w // 3, cv2.BORDER_CONSTANT, value=(30, 30, 30))
    faces = fa.get(bgr)
    return max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1])) if faces else None

from diffusers import StableDiffusionImg2ImgPipeline, AutoencoderKL, DPMSolverMultistepScheduler
vae = AutoencoderKL.from_pretrained(os.path.join(MODELS, 'vae'), torch_dtype=torch.float32)
pipe = StableDiffusionImg2ImgPipeline.from_pretrained(os.path.join(MODELS, 'rv51'), vae=vae, torch_dtype=torch.float32, safety_checker=None, requires_safety_checker=False)
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, algorithm_type='dpmsolver++', use_karras_sigmas=True)
pipe.load_ip_adapter(os.path.join(MODELS, 'faceid'), subfolder='', weight_name='ip-adapter-faceid_sd15.bin', image_encoder_folder=None)
pipe.load_lora_weights(os.path.join(MODELS, 'faceid'), weight_name='ip-adapter-faceid_sd15_lora.safetensors', adapter_name='faceid')
LCM = os.environ.get('LCM') == '1'  # fast mode: a few steps instead of ~24 (about 4x quicker)
if LCM:
    from diffusers import LCMScheduler
    pipe.load_lora_weights(os.path.join(MODELS, 'lcm'), weight_name='pytorch_lora_weights.safetensors', adapter_name='lcm')
    pipe.set_adapters(['faceid', 'lcm'], adapter_weights=[0.6, 1.0])
    pipe.scheduler = LCMScheduler.from_config(pipe.scheduler.config)
else:
    pipe.set_adapters(['faceid'], adapter_weights=[0.6])
pipe.set_ip_adapter_scale(ID_SCALE)
pipe.set_progress_bar_config(disable=True)

NEG = 'blurry, deformed face, two faces, double exposure, ghosting, extra eyes, cartoon, bitmoji, illustration, painting, drawing, 3d render, cgi, airbrushed, smooth plastic skin, doll, text, watermark, frame, lowres, jpeg artifacts, bad teeth, cross-eyed'
cos = lambda a, b: float(np.dot(a, b))

def skin_region(bgr):
    """A soft mask over the face, ears and neck (not the hair or background), from the face points."""
    pts = mm.landmarks(bgr)
    if pts is None: return None, None
    oval = pts[mm.OVAL]
    hard = np.zeros(bgr.shape[:2], np.uint8)
    cv2.fillConvexPoly(hard, cv2.convexHull(np.int32(oval)), 255)
    c = oval.mean(0); chin = pts[152]; jaw_w = np.ptp(oval[:, 0])
    soft = hard.copy()
    cv2.fillConvexPoly(soft, cv2.convexHull(np.int32(c + (oval - c) * np.float32([1.15, 1.05]))), 255)
    cv2.ellipse(soft, (int(chin[0]), int(chin[1] + jaw_w * 0.35)), (int(jaw_w * 0.36), int(jaw_w * 0.5)), 0, 0, 360, 255, -1)  # neck
    soft = cv2.GaussianBlur(soft, (0, 0), bgr.shape[0] / 40).astype(np.float32) / 255
    return hard, soft

def match_skin(out_rgb, base_bgr):
    """Set the painted face's skin tone to the in-between tone of the starting picture (the AI drifts
    toward one star's colouring; this keeps it truly half and half)."""
    out = cv2.cvtColor(np.array(out_rgb), cv2.COLOR_RGB2BGR)
    base = cv2.resize(base_bgr, out.shape[1::-1])
    ho, so = skin_region(out); hb, _ = skin_region(base)
    if ho is None or hb is None: return out_rgb
    lo = cv2.cvtColor(out, cv2.COLOR_BGR2LAB).astype(np.float32); lb = cv2.cvtColor(base, cv2.COLOR_BGR2LAB).astype(np.float32)
    # Inner face only for measuring (no hair, no shadows at the edge)
    ho = cv2.erode(ho, np.ones((25, 25), np.uint8)); hb = cv2.erode(hb, np.ones((25, 25), np.uint8))
    # Shift the whole picture evenly (not just the face), so there are no blotches or edges
    for ch, k in ((0, 0.75), (1, 0.85), (2, 0.85)):
        d = cv2.mean(lb[:, :, ch], mask=hb)[0] - cv2.mean(lo[:, :, ch], mask=ho)[0]
        lo[:, :, ch] += d * k
    return Image.fromarray(cv2.cvtColor(cv2.cvtColor(np.clip(lo, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR), cv2.COLOR_BGR2RGB))

SKIN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'merge-skin.json')))
def describe(wikis, who):
    """Words for the blended person: the in-between complexion (otherwise the AI drifts to the lighter one)."""
    t = [SKIN.get(w) for w in wikis]
    if None in t: return who
    a = sum(t) / 2
    if abs(t[0] - t[1]) < 2 and STYLE != 'studio': return who  # similar colouring: the photo already carries it (a studio repaint doesn't, so it's always said)
    tone = 'fair' if a <= 1.4 else 'light' if a <= 2.2 else 'tan' if a <= 2.7 else 'light brown' if a <= 3.6 else 'brown' if a <= 4.8 else 'dark brown'
    return f'{who} with {tone} skin'

def paint(init, emb, who, seed):
    pos = torch.from_numpy(emb).float().reshape(1, 1, 1, 512)
    if STYLE == 'studio':  # a fresh portrait (like faces.wtf's): plain backdrop, even light, nothing left of either photo's setting
        prompt = f'studio portrait photo of a {who}, head and shoulders, looking at the camera, plain soft grey backdrop, soft even studio lighting, real skin texture, sharp focus, photorealistic, 85mm'
    else:
        prompt = f'candid photo of a {who}, real skin texture with pores and fine lines, natural lighting, sharp focus, raw photo, dslr, photorealistic'
    g = torch.Generator().manual_seed(seed)
    if LCM: return pipe(prompt=prompt, image=init, strength=STRENGTH, num_inference_steps=max(STEPS, int(round(6 / STRENGTH))), guidance_scale=1.5,
                ip_adapter_image_embeds=[torch.cat([torch.zeros_like(pos), pos])], generator=g).images[0]
    return pipe(prompt=prompt, negative_prompt=NEG, image=init, strength=STRENGTH, num_inference_steps=STEPS, guidance_scale=6.0,
                ip_adapter_image_embeds=[torch.cat([torch.zeros_like(pos), pos])], generator=g).images[0]

def main():
    os.makedirs(OUTDIR, exist_ok=True); os.makedirs(MORPHS, exist_ok=True)
    log = []
    for n, m in enumerate(MERGES):
        if ONLY and n not in ONLY: continue
        wikis = [PEOPLE[p['index']]['wiki'] for p in m['people']]
        (A, pa), (B, pb) = load(wikis[0]), load(wikis[1])
        if pa is None or pb is None: print('skip (no face)', m['file'], wikis); continue
        fA, fB = face_of(A), face_of(B)
        if fA is None or fB is None: print('skip (no identity)', m['file'], wikis); continue
        # The real-photo morph (one star's hair, lighting and backdrop, the face blended 50/50 and the whole
        # picture shifted to the in-between skin tone), so the result stays a real-looking photo
        base = mm.merge(A, pa, B, pb) if os.environ.get('BASE') != 'studio' else None
        if base is None and os.environ.get('BASE') != 'studio': base = mm.merge(B, pb, A, pa)  # the other star's head
        if base is None and os.environ.get('BASE') != 'studio': base = relaxed_merge(A, pa, B, pb)
        if base is None: base = balanced_morph(A, pa, B, pb)
        if base is None: print('skip (no morph)', m['file'], wikis); continue
        cv2.imwrite(os.path.join(MORPHS, m['file']), base, [cv2.IMWRITE_JPEG_QUALITY, 90])
        init = Image.fromarray(cv2.cvtColor(base, cv2.COLOR_BGR2RGB))
        eA, eB = fA.normed_embedding, fB.normed_embedding
        sexes = {('F' if w in SKIN.get('_women', []) else 'M') for w in wikis}  # not the detector's guess, which can be wrong
        who = describe(wikis, 'man' if sexes == {'M'} else 'woman' if sexes == {'F'} else 'androgynous person')
        w, best = 0.5, None
        for k in range(TRIES):
            emb = w * eA + (1 - w) * eB; emb = emb / np.linalg.norm(emb)
            img = paint(init, emb, who, 1234 + n * 7 + k)
            os.makedirs(os.path.join(MORPHS, 'tries'), exist_ok=True); img.save(os.path.join(MORPHS, 'tries', f"{m['file'][:-4]}-{k}.jpg"))
            f = face_of(cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR))
            if f is None: continue
            sa, sb = cos(f.normed_embedding, eA), cos(f.normed_embedding, eB)
            # Both should show: score by the weaker likeness, minus a penalty for leaning to one side
            score = min(sa, sb) - 0.5 * abs(sa - sb)
            print(f'  {m["file"]} ({who}) try {k} w={w:.2f}  like {wikis[0]} {sa:.2f}  like {wikis[1]} {sb:.2f}  score {score:.3f}', flush=True)
            if best is None or score > best[0]: best = (score, img, sa, sb, w)
            if abs(sa - sb) < 0.05 and min(sa, sb) > 0.22: break
            w = float(np.clip(w + (0.14 if sb > sa else -0.14) * (1 if k == 0 else 0.6), 0.2, 0.8))  # lean toward whoever is missing
        if best is None: print('skip (no face painted)', m['file']); continue
        final = match_skin(best[1], base)
        final.resize((448, 448), Image.LANCZOS).save(os.path.join(OUTDIR, m['file']), quality=90)
        log.append({'file': m['file'], 'people': wikis, 'like': [round(best[2], 3), round(best[3], 3)], 'w': best[4]})
        print('done', m['file'], wikis, f'like {best[2]:.2f} / {best[3]:.2f}', flush=True)
    json.dump(log, open(os.path.join(MORPHS, 'balance.json'), 'w'), indent=1)

if __name__ == '__main__':
    main()
