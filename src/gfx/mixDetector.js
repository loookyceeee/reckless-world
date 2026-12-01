// GFX NEXT mix analyser core: beat / tempo / bass-energy / build-drop detector for electronic music.
// Pure and self-contained (no imports, no outer references) so the SAME function runs inside the AudioWorklet (its source
// is stringified into the worklet module) and in node for offline tests (tools/gfx/mixtest.mjs).
// push(mono Float32Array, timeOfFirstSample) -> updates .out { bpm, conf, beatT, bass, energy, high, onset, state }.
// States: intro (no steady kick yet) -> groove (kick) -> build (kick gone: breakdown / riser) -> drop (kick back after a
// build, held >= 8 bars) -> groove.
export function MixDetector(sr) {
  const HOP = 256, rate = sr / HOP, ring = Math.round(8 * rate);
  const O = new Float32Array(ring); let w = 0, filled = 0, hops = 0;
  const a1 = 1 - Math.exp(-2 * Math.PI * 100 / sr), aH = 1 - Math.exp(-2 * Math.PI * 3000 / sr);
  let l1 = 0, l2 = 0, lh = 0, bP1 = 0, bP2 = 0, bP3 = 0, buf = new Float32Array(HOP), bi = 0, tBuf = 0;
  const ema = (s, x, sec) => s + (x - s) * (1 - Math.exp(-1 / (sec * rate)));
  let bS = 0, bL = 0, eS = 0, eRef = 1e-9, hS = 0, hL = 1e-9, bRef = 1e-9, onsetEnv = 0;
  let bpm = 0, conf = 0, beatT = 0, lastTempo = 0, state = 'intro', since = 0, kickT = 0, noKickT = 0, dropUntil = 0;
  const out = { bpm: 0, conf: 0, beatT: 0, bass: 0, energy: 0, high: 0, onset: 0, state: 'intro', t: 0 };
  function tempo(tNow) {
    const n = Math.min(filled, ring); if (n < rate * 3) return; const x = new Float32Array(n); let m = 0;
    for (let i = 0; i < n; i++) { let v = 0; for (let k = -2; k <= 2; k++) { const j = Math.min(n - 1, Math.max(0, i + k)); v += (3 - Math.abs(k)) * O[(w - n + j + ring) % ring]; } x[i] = v / 9; m += x[i]; } m /= n; // 5-tap smoothing: autocorrelation of raw impulses aliases at hop resolution for (let i = 0; i < n; i++) x[i] -= m;
    let ac0 = 0; for (let i = 0; i < n; i++) ac0 += x[i] * x[i]; if (ac0 <= 0) { conf = 0; return; }
    const ac = (lag) => { const li = Math.floor(lag), f = lag - li; let s = 0; for (let i = li + 1; i < n; i++) s += x[i] * (x[i - li] * (1 - f) + x[i - li - 1] * f); return s / ac0; };
    const score = (b) => { const lag = 60 * rate / b; return (ac(lag) + 0.5 * ac(2 * lag) + 0.25 * ac(4 * lag)) * Math.exp(-0.5 * (Math.log2(b / 126) / 0.6) ** 2); };
    let best = 0, bestS = -1e9; for (let b = 90; b <= 180; b += 1) { const s = score(b); if (s > bestS) { bestS = s; best = b; } } // coarse, then fine
    for (let b = best - 1; b <= best + 1; b += 0.05) { const s = score(b); if (s > bestS) { bestS = s; best = b; } }
    let c = ac(60 * rate / best); conf = Math.max(0, Math.min(1, c * 2.2));
    const kickNow = bS > 0.3 * bRef && bRef > 1e-8; // tempo only follows sections with a kick (breakdowns keep the last tempo)
    if (conf > 0.2 && (kickNow || !bpm)) bpm = bpm && Math.abs(best - bpm) < 2 ? bpm + (best - bpm) * 0.25 : best;
    if (!bpm) return; const P = 60 * rate / bpm; let bp = 0, bv = -1e9; const K = Math.floor(Math.min(n, rate * 4) / P) - 1;
    for (let ph = 0; ph < P; ph += 1) { let s = 0; for (let k = 0; k < K; k++) { const idx = n - 1 - Math.round(ph + k * P); if (idx >= 0) s += x[idx]; } if (s > bv) { bv = s; bp = ph; } }
    if (kickNow || !beatT) beatT = tNow - bp / rate; // breakdowns free-run on the last grid (no kick to lock to)
  }
  function hop(tNow) {
    let bE = 0, hE = 0, tE = 0; for (let i = 0; i < HOP; i++) { const v = buf[i]; l1 += a1 * (v - l1); l2 += a1 * (l1 - l2); lh += aH * (v - lh); bE += l2 * l2; const h = v - lh; hE += h * h; tE += v * v; }
    bE /= HOP; hE /= HOP; tE /= HOP; hops++;
    // onset = log-energy rise of the sub band over the previous 3 hops (attack-sensitive, level-independent)
    const o = Math.max(0, Math.log(bE + 1e-7) - Math.log((bP1 + bP2 + bP3) / 3 + 1e-7)); bP3 = bP2; bP2 = bP1; bP1 = bE; O[w] = Math.min(o, 6); w = (w + 1) % ring; filled++;
    onsetEnv = Math.max(onsetEnv * Math.exp(-1 / (0.08 * rate)), Math.min(1, o / 2.5));
    bS = ema(bS, bE, 0.35); bL = ema(bL, bE, 6); eS = ema(eS, tE, 0.3); hS = ema(hS, hE, 0.3); hL = ema(hL, hE, 6);
    eRef = Math.max(eRef * Math.exp(-1 / (30 * rate)), eS); if (conf > 0.25) bRef = Math.max(bRef * Math.exp(-1 / (40 * rate)), bS);
    if (tNow - lastTempo > 0.25) { lastTempo = tNow; tempo(tNow); }
    const dt = 1 / rate; const kick = bS > 0.3 * bRef && bRef > 1e-8; if (kick) { kickT += dt; noKickT = 0; } else { noKickT += dt; kickT = 0; }
    const bar = bpm ? 240 / bpm : 1.9; since += dt;
    if (state === 'intro' && kickT > 1.0) { state = 'groove'; since = 0; }
    else if ((state === 'groove' || state === 'drop') && noKickT > 1.2 && tNow > dropUntil) { state = 'build'; since = 0; }
    else if (state === 'build' && kickT > 0.12 && since > 2 * bar) { state = 'drop'; since = 0; dropUntil = tNow + 8 * bar; }
    else if (state === 'drop' && tNow > dropUntil && kick) { state = 'groove'; since = 0; }
    out.bpm = bpm; out.conf = conf; out.beatT = beatT; out.bass = Math.min(1.5, bS / bRef); out.energy = Math.min(1, eS / eRef); out.high = Math.min(3, hS / hL); out.onset = onsetEnv; out.state = state; out.t = tNow;
  }
  return { out, push(x, t0) { for (let i = 0; i < x.length; i++) { buf[bi++] = x[i]; if (bi === HOP) { bi = 0; hop(t0 + (i + 1) / sr); } } } };
}
