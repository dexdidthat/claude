"""Record the Spelling Bee pronouncer: every word, and its sentence, in a clear American voice.

Uses Kokoro (free, open-source neural text-to-speech, runs offline on a normal computer) with its
American "Heart" voice (its clearest), then ffmpeg to make small MP3s in public/audio/bee/. Run it again after
changing spelling-words.js:

    python -m venv tts && tts/bin/pip install kokoro soundfile   (the model downloads from Hugging Face)
    tts/bin/python tools/make-bee-audio.py [voice]               (default voice: af_heart)

Files are named by a short hash of the word (the same hash spell.js uses), so the file
list doesn't spell out the answers.

Why the words aren't recorded on their own: a speech voice reading one lone word tends to tack a junk
syllable on the front ("often" came out as "I'm often", "people" as "and people"). So each word is
spoken inside a short phrase ("The word is often.") and cut out at the exact moment the word starts,
using the voice's own word timings. Every word clip is then checked by a speech recognizer
(faster-whisper, free, offline); if it can't make the word out, other phrasings and voices are tried
and the clearest take is kept. Words that never pass are listed at the end.

    WORDS_ONLY=1   re-record only the word clips (not the sentences or the judge's lines)
"""
import json, os, re, subprocess, sys, tempfile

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


RATE = 24000
_whisper = None
def heard(audio):
    """What a speech recognizer hears in this clip (lowercase letters only), or None if it isn't installed."""
    global _whisper
    try:
        from faster_whisper import WhisperModel
        import scipy.signal as ss
    except ImportError:
        return None
    if _whisper is None: _whisper = WhisperModel('small.en', device='cpu', compute_type='int8')
    a16 = ss.resample_poly(audio, 2, 3).astype(np.float32)
    segs, _ = _whisper.transcribe(a16, language='en', beam_size=5, without_timestamps=True)
    return re.sub(r'[^a-z]', '', ' '.join(x.text for x in segs).lower())


def word_take(pipe, word, voice, carrier, speed):
    """Say the word inside a carrier phrase and cut it out where the word starts."""
    rs = list(pipe(carrier.format(word), voice=voice, speed=speed))
    if not rs: return None
    r = rs[-1]; audio = np.asarray(r.audio)
    want = re.sub(r'[^a-z]', '', word.lower())
    hits = [t for t in (r.tokens or []) if re.sub(r'[^a-z]', '', t.text.lower()) == want and t.start_ts is not None]
    if not hits: return None
    start = max(0, int((hits[-1].start_ts - 0.03) * RATE))
    return audio[start:]


TAKES = [('af_heart', 'The word is {}.', 0.85), ('af_heart', 'Please spell {}.', 0.85), ('am_michael', 'The word is {}.', 0.85),
         ('af_bella', 'The word is {}.', 0.85), ('am_fenrir', 'Your word is {}.', 0.85), ('af_heart', 'The word is {}.', 0.75)]


def best_word(pipes, word):
    """The first take a speech recognizer understands; otherwise the first take."""
    want = re.sub(r'[^a-z]', '', word.lower())
    first = None
    for voice, carrier, speed in TAKES:
        if voice[0] not in pipes: pipes[voice[0]] = KPipeline(lang_code=voice[0])
        pipe = pipes[voice[0]]
        a = word_take(pipe, word, voice, carrier, speed)
        if a is None: continue
        if first is None: first = a
        h = heard(a)
        if h is None or h == want: return a, True
    return first, False


def save(audio, dest, short):
    # A little silence up front (some speakers swallow the first moment), a soft fade so nothing clicks.
    # Short word clips get a plain volume match instead of loudness normalising, which pumps on tiny clips.
    audio = np.concatenate([np.zeros(int(0.12 * RATE), np.float32), np.asarray(audio, np.float32)])
    with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
        sf.write(tmp.name, audio, RATE)
        level = 'dynaudnorm=f=150:g=5,volume=-1dB' if short else 'loudnorm=I=-18:TP=-2'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp.name, '-af', f'afade=t=in:d=0.01,areverse,afade=t=in:d=0.08,areverse,{level}',
                        '-ac', '1', '-ar', str(RATE), '-b:a', '64k', dest], check=True)


def main(voice='af_heart'):
    words = json.loads(subprocess.check_output(['node', '-e', "console.log(JSON.stringify(require('./spelling-words')))"], cwd=ROOT))
    pipes = {voice[0]: KPipeline(lang_code=voice[0])}  # 'a' American English (af_/am_ voices), 'b' British
    pipe = pipes[voice[0]]
    os.makedirs(OUT, exist_ok=True)
    jobs, failed = [], []
    for grade in words.values():
        for word, _definition, sentence in grade:
            key = fnv(word.lower())
            jobs.append((f'{key}-w', word, None))
            if not os.environ.get('WORDS_ONLY'): jobs.append((f'{key}-s', sentence.replace('___', word), 0.9))
    # The judge's lines
    if not os.environ.get('WORDS_ONLY'):
        for name, text in [('correct', 'That is correct.'), ('wrong', "I'm sorry, that is incorrect."), ('time', "I'm sorry, time is up.")]:
            jobs.append((name, text, 0.95))
    for n, (name, text, speed) in enumerate(jobs):
        dest = os.path.join(OUT, name + '.mp3')
        if os.environ.get('ONLY_NEW') and os.path.exists(dest): continue  # ONLY_NEW=1: just record words added since last time
        if speed is None:  # a word clip
            audio, ok = best_word(pipes, text)
            if not ok: failed.append(text)
            save(audio, dest, True)
        else:
            save(np.concatenate([np.asarray(a) for _, _, a in pipe(text, voice=voice, speed=speed)]), dest, False)
        if n % 25 == 0: print(n, '/', len(jobs), flush=True)
    if failed: print('never clearly understood:', ', '.join(failed))
    print(f'{len(jobs)} clips in {OUT}')


if __name__ == '__main__':
    main(*sys.argv[1:2])
