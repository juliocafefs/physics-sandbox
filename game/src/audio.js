// Sound for Sandbox Forge, synthesised with WebAudio — no audio files. Thuds scale with
// impact strength, TNT gets a noise burst and a low boom, balloons pop, rockets whoosh, and
// a small arpeggio celebrates a finished challenge. The context wakes on the first gesture,
// as browsers require, and a mute toggle lives in the top bar.

export function createAudio() {
  const state = { ctx: null, master: null, muted: false, lastThud: 0, lastClick: 0 };

  function ensure() {
    if (state.ctx) {
      if (state.ctx.state === 'suspended') state.ctx.resume();
      return state.ctx;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      state.ctx = new Ctor();
      state.master = state.ctx.createGain();
      state.master.gain.value = 0.5;
      state.master.connect(state.ctx.destination);
    } catch {
      state.ctx = null;
    }
    return state.ctx;
  }

  function tone(freqFrom, freqTo, seconds, type, volume, when = 0) {
    const ctx = ensure();
    if (!ctx || state.muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(state.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, volume, filterFreq, when = 0) {
    const ctx = ensure();
    if (!ctx || state.muted) return;
    const t0 = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    src.connect(filter).connect(gain).connect(state.master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      state.muted = !state.muted;
      return state.muted;
    },
    get muted() { return state.muted; },
    click() {
      const now = performance.now();
      if (now - state.lastClick < 40) return;
      state.lastClick = now;
      tone(660, 440, 0.06, 'triangle', 0.12);
    },
    place() { tone(240, 150, 0.09, 'triangle', 0.2); noise(0.05, 0.08, 1200); },
    thud(strength) {
      const now = performance.now();
      if (now - state.lastThud < 55) return;
      state.lastThud = now;
      const v = Math.min(0.5, 0.08 + strength / 900000);
      tone(120, 45, 0.13, 'sine', v);
      noise(0.07, v * 0.5, 700);
    },
    snap() { noise(0.09, 0.25, 2600); tone(320, 90, 0.08, 'square', 0.1); },
    pop() { tone(520, 90, 0.11, 'square', 0.22); noise(0.06, 0.2, 3000); },
    fuse() { noise(0.35, 0.1, 5200); },
    boom() {
      noise(0.55, 0.65, 900);
      tone(90, 28, 0.6, 'sine', 0.65);
      noise(0.2, 0.3, 3000, 0.01);
    },
    whoosh() { noise(0.3, 0.12, 1400); },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.2, i * 0.09));
      tone(1319, 1319, 0.3, 'triangle', 0.18, 0.4);
    },
  };
}
