"""Record the Spelling Bee pronouncer: every word, and its sentence, in a natural British voice.

Uses Piper (free, open-source neural text-to-speech, runs offline) with the "Alan" British
English voice, then ffmpeg to make small MP3s in public/audio/bee/. Run it again after
changing spelling-words.js:

    python -m venv tts && tts/bin/pip install piper-tts
    (download en_GB-alan-medium.onnx and .onnx.json from huggingface.co/rhasspy/piper-voices)
    tts/bin/python tools/make-bee-audio.py path/to/en_GB-alan-medium.onnx

Files are named by a short hash of the word (the same hash spell.js uses), so the file
list doesn't spell out the answers.
"""
import json, os, subprocess, sys, tempfile, wave

from piper import PiperVoice, SynthesisConfig

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'audio', 'bee')


def fnv(s):
    h = 0x811C9DC5
    for ch in s:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return format(h, '08x')


def main(model):
    words = json.loads(subprocess.check_output(['node', '-e', "console.log(JSON.stringify(require('./spelling-words')))"], cwd=ROOT))
    voice = PiperVoice.load(model)
    os.makedirs(OUT, exist_ok=True)
    jobs = []
    for grade in words.values():
        for word, _definition, sentence in grade:
            key = fnv(word.lower())
            # The word alone, a touch slower, like a pronouncer reading from a card
            jobs.append((f'{key}-w', f'{word}.', SynthesisConfig(length_scale=1.18, noise_scale=0.6)))
            jobs.append((f'{key}-s', sentence.replace('___', word), SynthesisConfig(length_scale=1.05, noise_scale=0.6)))
    # The judge's lines
    for name, text in [('correct', 'That is correct.'), ('wrong', "I'm sorry, that is incorrect."), ('time', "I'm sorry, time is up.")]:
        jobs.append((name, text, SynthesisConfig(length_scale=1.05, noise_scale=0.6)))
    for name, text, cfg in jobs:
        dest = os.path.join(OUT, name + '.mp3')
        with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
            with wave.open(tmp.name, 'wb') as wav:
                voice.synthesize_wav(text, wav, syn_config=cfg)
            # Mono 64 kbps MP3 with a short fade in and out so nothing clicks
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp.name, '-af', 'afade=t=in:d=0.02,areverse,afade=t=in:d=0.08,areverse,loudnorm=I=-18:TP=-2',
                            '-ac', '1', '-ar', '22050', '-b:a', '64k', dest], check=True)
    print(f'{len(jobs)} clips in {OUT}')


if __name__ == '__main__':
    main(sys.argv[1])
