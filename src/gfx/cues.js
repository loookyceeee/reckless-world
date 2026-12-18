// GFX NEXT cue engine: event-driven light states on the game's beat clock (AUDIT_AND_PLAN §3d, after the AFTERS reference).
// A 32-bar show loops: INTRO (red, slow) -> BUILD (tilts up, capped strobe roll) -> DROP (instant white snap, strobes,
// lasers, CO2) -> GROOVE (red/white alternating bars, CO2 every 4 bars). cue(name) forces a section now (DJ / debug / future
// MIDI). Colour changes SNAP (no fades) on bar boundaries, like a real desk on a drop.
// Photosensitivity: any full-field flash (strobe light + exposure punch) is rate-limited to <= 3 per second, always;
// REDUCED FLASHING removes full-field flashes entirely and keeps fixture pulses at <= 1 Hz, 40 %.
import { FLASH } from './presets.js';

export const RED = [1.0, 0.035, 0.05], WHITE = [0.88, 0.93, 1.0], DEEP = [0.55, 0.0, 0.03];
const SECTIONS = [
  { name: 'intro', from: 0, to: 8 }, { name: 'build', from: 8, to: 16 }, { name: 'drop', from: 16, to: 24 }, { name: 'groove', from: 24, to: 32 },
];
export function createCues() {
  let force = null, lastFlash = -10, lastCO2Bar = -1, co2Manual = false, prevBar = -1;
  const S = { section: 'intro', bar: 0, beat: 0, ph: 0, kick: 0, color: RED.slice(), beamColor: RED.slice(), white: 0, intensity: 0.7,
    strobe: 0, flash: 0, punch: 0, lasers: 0, co2: false, spread: 0.3, tilt: 0.25, speed: 0.4, haze: 0.9, pattern: 0, reduced: false, barStart: false };
  function sectionOf(bar) { const b = ((bar % 32) + 32) % 32; return SECTIONS.find(s => b >= s.from && b < s.to); }
  return {
    S,
    cue(name) { // 'intro' | 'build' | 'drop' | 'groove' | 'red' | 'white' | 'co2'
      if (name === 'co2') { co2Manual = true; return; }
      const sec = name === 'red' ? 'intro' : name === 'white' ? 'drop' : name; const s = SECTIONS.find(x => x.name === sec); if (!s) return;
      force = { sec: s, at: null }; if (sec === 'drop') co2Manual = true; // a forced drop fires the jets on the cut, like a desk GO
    },
    update(beat, now) {
      S.reduced = FLASH.reduced;
      let bar = Math.floor(beat / 4);
      if (force) { if (force.at === null) force.at = bar - force.sec.from; } // shift the loop so the forced section starts this bar
      const loopBar = force ? bar - force.at : bar;
      const sec = sectionOf(loopBar), lb = ((loopBar % 32) + 32) % 32, inSec = lb - sec.from; // bar within section 0..7
      const ph = beat % 1, kick = Math.exp(-ph * 6); S.beat = beat; S.ph = ph; S.kick = kick; S.bar = lb; S.section = sec.name;
      S.barStart = bar !== prevBar; prevBar = bar;
      let white = 0, intensity = 0.7, strobe = 0, lasers = 0, spread = 0.3, tilt = 0.25, speed = 0.35, haze = 0.9, pattern = 0;
      if (sec.name === 'intro') { white = 0; intensity = 0.55 + 0.25 * kick; speed = 0.25; spread = 0.25 + 0.1 * Math.sin(beat * 0.1); tilt = 0.2; pattern = 0; }
      else if (sec.name === 'build') { const u = (inSec + (beat % 4) / 4) / 8; white = 0; // build stays RED to the last beat: the drop is a clean red -> white cut intensity = 0.55 + 0.45 * u + 0.2 * kick; speed = 0.35 + u * 0.9;
        spread = 0.25 + u * 0.6; tilt = 0.2 + u * 0.7; pattern = 1; if (inSec >= 6) strobe = 1; lasers = u > 0.5 ? 0.5 : 0; }
      else if (sec.name === 'drop') { white = 1; intensity = 1.0 + 0.35 * kick; speed = 1.2; spread = 1.0; tilt = 0.55 + 0.25 * Math.sin(beat * Math.PI / 2); pattern = 2; strobe = inSec < 2 || inSec >= 6 ? 1 : 0; lasers = 1; haze = 1.15; }
      else { white = lb % 2 ? 1 : 0; intensity = 0.85 + 0.3 * kick; speed = 0.8; spread = 0.75; tilt = 0.45; pattern = 3; lasers = 0.8; }
      // strobe: hits land on beats (140 BPM = 2.33 Hz), never faster than FLASH.MAX_HZ
      let flash = 0;
      if (strobe) { const minGap = 1 / (S.reduced ? FLASH.REDUCED_HZ : FLASH.MAX_HZ); if (ph < 0.08 && now - lastFlash >= minGap) lastFlash = now;
        const age = now - lastFlash; flash = age < 0.06 ? 1 : 0; if (S.reduced) flash = age < 0.18 ? 0.4 : 0; }
      S.strobe = strobe; S.flash = flash; S.punch = S.reduced ? 0 : flash; // full-field exposure punch only when not reduced
      const c = white ? WHITE : RED; for (let i = 0; i < 3; i++) { S.color[i] = c[i]; S.beamColor[i] = c[i]; }
      S.white = white; S.intensity = intensity; S.lasers = lasers; S.spread = spread; S.tilt = tilt; S.speed = speed; S.haze = haze; S.pattern = pattern;
      // CO2: on the downbeat of bars 16, 20, 24, 28 (and on demand)
      S.co2 = false; if (co2Manual) { S.co2 = true; co2Manual = false; }
      if (S.barStart && (lb === 16 || lb === 20 || lb === 24 || lb === 28) && lastCO2Bar !== bar) { S.co2 = true; lastCO2Bar = bar; }
      return S;
    },
  };
}
