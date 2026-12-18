// GFX NEXT mix-driven lights (Phase 2 core): an OPTIONAL hosted-audio path. A same-origin HTMLAudio element feeds WebAudio:
// an AnalyserNode (spectrum for the debug overlay / fallback energy) and an AudioWorklet running MixDetector on the audio
// thread (beats, tempo, bass energy, intro/groove/build/drop), so detection stays sample-accurate whatever the frame rate.
// The game's light cue engine then follows the music: its beat clock comes from the detected grid and its sections follow
// the detected state. Without a mix (or before the tempo locks, or with the radio on) it falls back to the 140 BPM clock.
// The SoundCloud radio iframe is untouched and never analysed (cross-origin; not possible). Titles are never shown.
import { MixDetector } from './mixDetector.js';

const WORKLET = () => `const MixDetector = ${MixDetector.toString()};
class RWMix extends AudioWorkletProcessor { constructor() { super(); this.d = MixDetector(sampleRate); this.n = 0; this.m = new Float32Array(128); this.port.onmessage = (e) => { if (e.data === 'reset') { this.d = MixDetector(sampleRate); this.n = 0; } }; }
  process(inputs) { const i = inputs[0]; if (i && i[0]) { const L = i[0], R = i[1] || L; if (this.m.length !== L.length) this.m = new Float32Array(L.length);
      for (let k = 0; k < L.length; k++) this.m[k] = (L[k] + R[k]) * 0.5; this.d.push(this.m, currentTime); if (++this.n % 12 === 0) this.port.postMessage(this.d.out); } return true; } }
registerProcessor('rw-mix', RWMix);`;

export function createMix({ url, label = 'MIX', gain = 0.9 }) {
  let ctx = null, el = null, an = null, vol = null, node = null, M = null, playing = false, wantPlay = false, initP = null, blocked = false, fb = null;
  let B = 0, lastNow = 0, lastLock = false; const spec = new Uint8Array(512);
  async function init() {
    el = new Audio(); el.src = url; el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous'; el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
    ctx = new (window.AudioContext || window.webkitAudioContext)(); const src = ctx.createMediaElementSource(el);
    an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.5; vol = ctx.createGain(); vol.gain.value = gain; src.connect(an); an.connect(vol).connect(ctx.destination);
    try { const blob = new Blob([WORKLET()], { type: 'application/javascript' }); const u = URL.createObjectURL(blob); await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u);
      node = new AudioWorkletNode(ctx, 'rw-mix', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); const z = ctx.createGain(); z.gain.value = 0;
      src.connect(node); node.connect(z).connect(ctx.destination); node.port.onmessage = (e) => { M = e.data; };
    } catch (e) { console.warn('gfx mix: no AudioWorklet, energy-only fallback', e && e.message); node = null; }
    el.addEventListener('playing', () => { playing = true; }); el.addEventListener('pause', () => { playing = false; });
  }
  const retry = () => { if (wantPlay) api.play(); };
  const api = {
    label,
    async play() { wantPlay = true; if (!initP) initP = init(); await initP; if (!wantPlay) return;
      try { if (ctx.state !== 'running') await ctx.resume(); await el.play(); blocked = false;
        if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: 'RECKLESS WORLD', artist: 'Reckless Raves' }); // never the file / mix title
      } catch (e) { blocked = true; console.warn('gfx mix: play blocked', e && e.name); for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, retry, { once: true, passive: true }); } },
    pause() { wantPlay = false; if (el) el.pause(); },
    restart() { if (el) try { el.currentTime = 0; } catch (e) { } if (node) node.port.postMessage('reset'); M = null; fb = null; lastLock = false; }, // new track position: fresh detector
    time() { return el ? el.currentTime : 0; },
    get playing() { return playing && !!el && !el.paused; }, get blocked() { return blocked; },
    // detector output (worklet) or analyser-only fallback (energy, no beat grid)
    read() { if (!an || !api.playing) return null;
      if (M) return M;
      an.getByteFrequencyData(spec); let b = 0, t = 0; for (let i = 1; i < 6; i++) b += spec[i]; for (let i = 1; i < 200; i++) t += spec[i];
      fb = fb || { bpm: 0, conf: 0, beatT: 0, state: 'groove', onset: 0, high: 1, eRef: 1, bRef: 1 }; fb.eRef = Math.max(fb.eRef * 0.999, t); fb.bRef = Math.max(fb.bRef * 0.999, b);
      fb.energy = t / fb.eRef; fb.bass = b / fb.bRef; return fb; },
    locked() { const m = api.read(); return !!(m && m.bpm > 0 && m.conf > 0.3 && m.beatT > 0); },
    // continuous beat count for the cue engine: free-runs at the detected tempo and is pulled onto the detected grid (PLL)
    beat() { const m = api.read(); const now = performance.now() / 1000; const dt = lastNow ? Math.min(0.25, now - lastNow) : 0; lastNow = now;
      if (!m || !(m.bpm > 0)) { lastLock = false; return null; }
      const per = 60 / m.bpm, at = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0); const ph = ((at - m.beatT) / per % 1 + 1) % 1;
      if (!lastLock) { B = Math.floor(B) + 4 + ph; lastLock = true; } else { B += dt / per; let e = ph - (B % 1); if (e > 0.5) e -= 1; if (e < -0.5) e += 1; B += e * Math.min(1, dt * 6); }
      return B; },
    spectrum() { if (an) an.getByteFrequencyData(spec); return spec; },
  };
  return api;
}

// mix source: ?gfxmix=test -> the CC0 test loop; ?gfxmix=0 -> off; otherwise public/gfx/mix/mix.json when "enabled" with a "src".
export async function resolveMix(base, Q) {
  const q = Q.get('gfxmix'); if (q === '0') return null;
  if (q === 'test') return { url: base + 'gfx/audio/rw_test_loop_128.mp3', label: 'TEST LOOP', gain: 0.8 };
  try { const r = await fetch(base + 'gfx/mix/mix.json', { cache: 'no-cache' }); if (!r.ok) return null; const c = await r.json();
    if (!c || !c.enabled || !c.src) return null; return { url: /^https?:/.test(c.src) ? c.src : base + 'gfx/mix/' + c.src, label: 'MIX', gain: +c.gain || 0.9 }; } catch (e) { return null; }
}
