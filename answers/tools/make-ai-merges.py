"""Turn each Face Mash merge into one clean, photoreal portrait with AI.

How it works (the same idea the face-blend games use):
  1. A face-recognition model (InsightFace) reads each person's photo and turns their face into an
     "identity" (a list of 512 numbers). Averaging two identities gives a person who looks like both.
  2. A photoreal image model (Stable Diffusion 1.5, Realistic Vision) paints a new portrait, steered
     toward that blended identity by IP-Adapter FaceID. Our landmark morph (tools/make-merges.py)
     is used as the starting picture, so pose, hair and shape come from the real pair and the AI
     turns it into one seamless person instead of two photos on top of each other.
All the models are free and run on a normal computer (no graphics card needed, about 1 minute each).

  python tools/make-ai-merges.py <models folder> <source photo folder> [merge numbers…]
Writes public/faces/merges/mNNN.jpg over the morph (keeps the morph as public/faces/morphs/mNNN.jpg).
"""
import json, os, sys, shutil, glob
import numpy as np, cv2, torch
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MODELS, SRC = sys.argv[1], sys.argv[2]
ONLY = [int(x) for x in sys.argv[3:]]
MERGES = json.load(open(os.path.join(ROOT, 'public/faces/merges.json')))
import subprocess
PEOPLE = json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require("./people.js")))'], cwd=ROOT))
STRENGTH = float(os.environ.get('STRENGTH', '0.45'))  # how much the AI repaints: more = cleaner but less like the two people
STEPS = int(os.environ.get('STEPS', '30'))
OUTDIR = os.environ.get('OUTDIR', os.path.join(ROOT, 'public/faces/merges'))
torch.set_num_threads(os.cpu_count())

from insightface.app import FaceAnalysis
app = FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])
app.prepare(ctx_id=-1, det_size=(640, 640))

def identity(wiki):
    path = glob.glob(os.path.join(SRC, f'src-{wiki}.*'))[0]
    img = cv2.imread(path)
    if img is None:
        img = cv2.cvtColor(np.array(Image.open(path).convert('RGB')), cv2.COLOR_RGB2BGR)
    faces = app.get(img)
    if not faces: return None
    f = max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))
    return f.normed_embedding, f.sex

from diffusers import StableDiffusionImg2ImgPipeline, AutoencoderKL, DPMSolverMultistepScheduler
vae = AutoencoderKL.from_pretrained(os.path.join(MODELS, 'vae'), torch_dtype=torch.float32)
pipe = StableDiffusionImg2ImgPipeline.from_pretrained(os.path.join(MODELS, 'rv51'), vae=vae, torch_dtype=torch.float32, safety_checker=None, requires_safety_checker=False)
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, algorithm_type='dpmsolver++', use_karras_sigmas=True)
pipe.load_ip_adapter(os.path.join(MODELS, 'faceid'), subfolder='', weight_name='ip-adapter-faceid_sd15.bin', image_encoder_folder=None)
pipe.load_lora_weights(os.path.join(MODELS, 'faceid'), weight_name='ip-adapter-faceid_sd15_lora.safetensors', adapter_name='faceid')
pipe.set_adapters(['faceid'], adapter_weights=[0.6])
pipe.set_ip_adapter_scale(float(os.environ.get('ID_SCALE', '0.7')))
pipe.set_progress_bar_config(disable=True)

NEG = 'blurry, deformed face, two faces, double exposure, ghosting, extra eyes, cartoon, painting, drawing, 3d render, text, watermark, frame, lowres, jpeg artifacts, bad teeth, cross-eyed'

os.makedirs(OUTDIR, exist_ok=True)
os.makedirs(os.path.join(ROOT, 'public/faces/morphs'), exist_ok=True)
for n, m in enumerate(MERGES):
    if ONLY and n not in ONLY: continue
    wikis = [PEOPLE[p['index']]['wiki'] for p in m['people']]
    ids = [identity(w) for w in wikis]
    if any(i is None for i in ids): print('skip (no face)', m['file'], wikis); continue
    emb = ids[0][0] + ids[1][0]
    emb = emb / np.linalg.norm(emb)
    sex = 'man' if ids[0][1] == 'M' and ids[1][1] == 'M' else 'woman' if ids[0][1] == 'F' and ids[1][1] == 'F' else 'person'
    pos = torch.from_numpy(emb).float().reshape(1, 1, 1, 512)
    embeds = torch.cat([torch.zeros_like(pos), pos])
    morph_keep = os.path.join(ROOT, 'public/faces/morphs', m['file'])
    src = os.path.join(ROOT, 'public/faces/merges', m['file'])
    if not os.path.exists(morph_keep): shutil.copy(src, morph_keep)
    init = Image.open(morph_keep).convert('RGB').resize((512, 512), Image.LANCZOS)
    who = sex if sex != 'person' else 'person, androgynous'
    prompt = f'close-up portrait photo of a {who}, face centered, looking at camera, natural skin texture, sharp focus, soft studio light, dark plain background, high detail, photorealistic, 85mm'
    g = torch.Generator().manual_seed(1234 + n)
    out = pipe(prompt=prompt, negative_prompt=NEG, image=init, strength=STRENGTH, num_inference_steps=STEPS, guidance_scale=6.0, ip_adapter_image_embeds=[embeds], generator=g).images[0]
    out.resize((448, 448), Image.LANCZOS).save(os.path.join(OUTDIR, m['file']), quality=90)
    print('done', m['file'], wikis, flush=True)
