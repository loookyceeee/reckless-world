// Offline test of the mix analyser: node tools/gfx/mixtest.mjs [audio file]  (decodes with ffmpeg, runs MixDetector,
// prints BPM / state timeline). Default: the CC0 test loop, which is 128 BPM with a build at 22.5 s and a drop at 37.5 s.
import { execFileSync } from 'child_process';
import { MixDetector } from '../../src/gfx/mixDetector.js';
const f = process.argv[2] || new URL('../../public/gfx/audio/rw_test_loop_128.mp3', import.meta.url).pathname; const SR = 44100;
const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4); const D = MixDetector(SR); let last = '', nextP = 0;
const loops = +(process.env.LOOPS || 2); const CH = 512;
for (let L = 0; L < loops; L++) for (let i = 0; i < x.length; i += CH) { const t = (L * x.length + i) / SR; D.push(x.subarray(i, i + CH), t); const o = D.out;
  if (o.state !== last) { console.log(t.toFixed(2).padStart(7), 'STATE', o.state.padEnd(7), 'bpm', o.bpm.toFixed(1), 'conf', o.conf.toFixed(2), 'bass', o.bass.toFixed(2)); last = o.state; }
  if (t >= nextP) { nextP += 5; console.log(t.toFixed(2).padStart(7), '     ', o.state.padEnd(7), 'bpm', o.bpm.toFixed(1), 'conf', o.conf.toFixed(2), 'bass', o.bass.toFixed(2), 'energy', o.energy.toFixed(2), 'grid err (beats, vs true 128)', ((((o.beatT * 128 / 60) % 1) + 1.5) % 1 - 0.5).toFixed(3)); } }
