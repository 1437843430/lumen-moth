// Synthesised WebAudio effects for Lumen Moth (no audio files at all).
// The AudioContext is created lazily on the first user gesture; M toggles
// mute without breaking the game when audio is unavailable.

const CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 987.77]; // C5 D5 E5 G5 B5

export function createAudio() {
  let ctx = null;
  let noise = null;
  let muted = false;

  function context() {
    if (muted) return null;
    if (ctx === null) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      const len = Math.floor(ctx.sampleRate * 0.14);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noise.getChannelData(0);
      let seed = 1337;
      for (let i = 0; i < len; i += 1) {
        seed = (seed * 16807) % 2147483647;
        data[i] = seed / 1073741823.5 - 1;
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(type, from, to, seconds, peak, delay = 0) {
    const ac = context();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const t1 = t0 + seconds;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(24, to), t1);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.012, seconds * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t1 + 0.01);
  }

  function burst(filterFreq, seconds, peak) {
    const ac = context();
    if (!ac || !noise) return;
    const t0 = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.value = 1.6;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + seconds + 0.01);
  }

  return {
    unlock() {
      context();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Short bright tick for a light-pulse. */
    shoot(spread) {
      tone('triangle', spread ? 860 : 740, 420, 0.048, 0.055);
    },
    /** Soft pop when a wisp bursts. */
    wispPop() {
      tone('sine', 290, 95, 0.11, 0.11);
      burst(950, 0.08, 0.06);
    },
    /** Starspore chime, climbing a pentatonic scale with the combo. */
    spore(combo, isRisk) {
      const idx = Math.max(0, Math.min(CHIME_NOTES.length - 1, combo - 1));
      const base = CHIME_NOTES[idx] * (isRisk ? 1.12 : 1);
      tone('sine', base, base * 1.02, 0.13, 0.085);
      tone('triangle', base * 1.5, base * 1.52, 0.11, 0.04, 0.025);
    },
    /** Airy shimmer for a near-miss graze. */
    graze() {
      tone('sine', 1240, 1680, 0.08, 0.045);
      tone('sine', 1560, 1980, 0.09, 0.035, 0.02);
    },
    /** Low thud when a life is lost. */
    hurt() {
      tone('sawtooth', 165, 58, 0.22, 0.13);
      tone('sine', 110, 44, 0.24, 0.14);
    },
    /** Crystal ring when the Lantern Shield absorbs a hit. */
    shieldBreak() {
      tone('triangle', 920, 310, 0.18, 0.09);
      tone('sine', 640, 220, 0.16, 0.06, 0.03);
    },
    /** Four-note harp arpeggio when a wave clears. */
    waveClear() {
      const notes = [392.0, 493.88, 587.33, 783.99];
      for (let i = 0; i < notes.length; i += 1) {
        tone('triangle', notes[i], notes[i] * 1.01, 0.17, 0.075, i * 0.065);
      }
    },
    /** Warm rising chord on a power-up pickup. */
    powerup() {
      tone('sine', 440, 659.25, 0.18, 0.075);
      tone('triangle', 659.25, 880, 0.2, 0.065, 0.045);
    },
    /** Low descending motif on game over. */
    gameOver() {
      tone('triangle', 293.66, 261.63, 0.22, 0.1, 0);
      tone('triangle', 246.94, 220.0, 0.24, 0.1, 0.18);
      tone('sine', 196.0, 130.81, 0.42, 0.12, 0.36);
    },
  };
}
