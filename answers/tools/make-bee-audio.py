"""Record the Spelling Bee pronouncer: every word, and its sentence, in a clear American voice.

Uses Kokoro (free, open-source neural text-to-speech, runs offline on a normal computer) with its
American "Heart" voice (its clearest), then ffmpeg to make small MP3s in public/audio/bee/. Run it again after
changing spelling-words.js:

    python -m venv tts && tts/bin/pip install kokoro soundfile   (the model downloads from Hugging Face)
    tts/bin/python tools/make-bee-audio.py [voice]               (default voice: af_heart)

Files are named by a short hash of the word (the same hash spell.js uses), so the file
list doesn't spell out the answers.
"""
import json, os, subprocess, sys, tempfile

import numpy as np, soundfile as sf
from kokoro import KPipeline

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'audio', 'bee')


def fnv(s):
    h = 0x811C9DC5
    for ch in s:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return format(h, '08x')


def main(voice='af_heart'):
    words = json.loads(subprocess.check_output(['node', '-e', "console.log(JSON.stringify(require('./spelling-words')))"], cwd=ROOT))
    pipe = KPipeline(lang_code=voice[0])  # 'a' American English (af_/am_ voices), 'b' British
    os.makedirs(OUT, exist_ok=True)
    jobs = []
    for grade in words.values():
        for word, _definition, sentence in grade:
            key = fnv(word.lower())
            # The word alone, a touch slower, like a pronouncer reading from a card
            jobs.append((f'{key}-w', f'{word}.', 0.8))
            jobs.append((f'{key}-s', sentence.replace('___', word), 0.9))
    # The judge's lines
    for name, text in [('correct', 'That is correct.'), ('wrong', "I'm sorry, that is incorrect."), ('time', "I'm sorry, time is up.")]:
        jobs.append((name, text, 0.95))
    for n, (name, text, speed) in enumerate(jobs):
        dest = os.path.join(OUT, name + '.mp3')
        if os.environ.get('ONLY_NEW') and os.path.exists(dest): continue  # ONLY_NEW=1: just record words added since last time
        audio = np.concatenate([np.asarray(a) for _, _, a in pipe(text, voice=voice, speed=speed)])
        with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
            sf.write(tmp.name, audio, 24000)
            # Mono 64 kbps MP3 with a short fade in and out so nothing clicks
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp.name, '-af', 'afade=t=in:d=0.02,areverse,afade=t=in:d=0.08,areverse,loudnorm=I=-18:TP=-2',
                            '-ac', '1', '-ar', '24000', '-b:a', '64k', dest], check=True)
        if n % 25 == 0: print(n, '/', len(jobs), flush=True)
    print(f'{len(jobs)} clips in {OUT}')


if __name__ == '__main__':
    main(*sys.argv[1:2])
