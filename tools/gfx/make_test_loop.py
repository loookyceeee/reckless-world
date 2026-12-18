# Original synthesised test loop for the GFX NEXT mix analyser (no samples: every sound is generated here). CC0 1.0.
# 128 BPM, 32 bars = 60 s, loops cleanly. Structure (bars): 0-3 INTRO (hats + pad, no kick) | 4-11 GROOVE (kick, bass,
# hats) | 12-19 BREAKDOWN/BUILD (no kick: pad, rising noise riser, snare roll in 16-19) | 20-27 DROP (kick, bass, clap,
# louder) | 28-31 GROOVE out.   python3 tools/gfx/make_test_loop.py  -> public/gfx/audio/rw_test_loop_128.mp3
import numpy as np, subprocess, os
SR = 44100; BPM = 128; BEAT = 60 / BPM; BAR = 4 * BEAT; NB = 32; N = int(round(NB * BAR * SR))
out = np.zeros((N, 2)); rng = np.random.default_rng(7); t_all = np.arange(N) / SR
def add(sig, at, gain=1.0, pan=0.0):
    i = int(round(at * SR)); j = min(N, i + len(sig)); s = sig[: j - i] * gain
    out[i:j, 0] += s * (1 - max(0, pan)); out[i:j, 1] += s * (1 + min(0, pan))
def kick():
    t = np.arange(int(0.45 * SR)) / SR; f = 48 + 110 * np.exp(-t * 28); ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 7.5) + 0.25 * np.exp(-t * 300) * rng.standard_normal(len(t))
def hat(open_=False):
    t = np.arange(int((0.2 if open_ else 0.05) * SR)) / SR; n = rng.standard_normal(len(t)); n = np.diff(n, prepend=0)
    return n * np.exp(-t * (18 if open_ else 90)) * 0.35
def clap():
    t = np.arange(int(0.25 * SR)) / SR; n = rng.standard_normal(len(t)); env = np.zeros_like(t)
    for d in (0, 0.011, 0.022): env += np.exp(-np.clip(t - d, 0, None) * 60) * (t >= d)
    return np.diff(n, prepend=0) * env * 0.5
def snare():
    t = np.arange(int(0.18 * SR)) / SR; return (0.6 * rng.standard_normal(len(t)) + 0.4 * np.sin(2 * np.pi * 190 * t)) * np.exp(-t * 22) * 0.45
def bassnote(f, dur):
    t = np.arange(int(dur * SR)) / SR; s = np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + np.sin(2 * np.pi * f * t)
    a = np.minimum(1, t / 0.005) * np.exp(-t * 3.0); return np.convolve(s * a, np.ones(24) / 24, 'same') * 0.35
def pad(f0, dur):
    t = np.arange(int(dur * SR)) / SR; s = sum(np.sin(2 * np.pi * f0 * r * t + k) for k, r in enumerate((1, 1.2, 1.5, 2.0)))
    return s * np.minimum(1, t / 1.5) * np.minimum(1, (dur - t) / 1.0) * 0.06
K, H, HO, C, SN = kick(), hat(), hat(True), clap(), snare()
for bar in range(NB):
    b0 = bar * BAR; groove = 4 <= bar < 12 or 28 <= bar; drop = 20 <= bar < 28; brk = 12 <= bar < 20
    for q in range(4):
        tb = b0 + q * BEAT
        if groove or drop: add(K, tb, 1.25 if drop else 1.05)
        add(H, tb + BEAT / 2, 0.8 if not brk else 0.4, 0.3)
        if drop or groove: add(HO, tb + BEAT / 2, 0.25, -0.2)
        if drop and q in (1, 3): add(C, tb, 0.9)
        if groove or drop:
            for e in (0.5, 0.75): add(bassnote(55 if (bar // 2) % 2 == 0 else 49, BEAT / 4), tb + e * BEAT, 0.5 if drop else 0.42)  # club balance: the kick owns the sub
    if brk or bar < 4: add(pad(110 if (bar // 2) % 2 == 0 else 98, BAR), b0, 1.0)
    if 16 <= bar < 20:  # snare roll: 4th notes -> 8ths -> 16ths -> 32nds
        div = [4, 8, 16, 32][bar - 16]
        for k in range(div): add(SN, b0 + k * BAR / div, 0.35 + 0.4 * (bar - 16 + k / div) / 4)
# riser over the build (bars 12-19): filtered noise, rising level and brightness
i0, i1 = int(12 * BAR * SR), int(20 * BAR * SR); n = rng.standard_normal(i1 - i0); u = np.linspace(0, 1, i1 - i0)
lp = np.zeros_like(n); a = 0.02 + 0.5 * u ** 2; acc = 0.0
for k in range(len(n)): acc += a[k] * (n[k] - acc); lp[k] = acc
r = (n - lp) * (u ** 2) * 0.22; out[i0:i1, 0] += r; out[i0:i1, 1] += r
out /= np.max(np.abs(out)) * 1.05
pcm = (out * 32767).astype('<i2').tobytes()
dst = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'gfx', 'audio', 'rw_test_loop_128.mp3')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '160k',
                '-metadata', 'title=RW test loop', '-metadata', 'comment=CC0 1.0', dst], input=pcm, check=True)
print('wrote', os.path.abspath(dst), os.path.getsize(dst), 'bytes')
