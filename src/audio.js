// Lightweight Web Audio API synthesizer for crisp board-game SFX
(function () {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', gain = 0.12, delay = 0, slideTo = null) {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  window.SFX = {
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    click() {
      tone(520, 0.06, 'sine', 0.08, 0, 620);
    },
    move() {
      tone(290, 0.09, 'triangle', 0.09, 0, 440);
    },
    coin() {
      tone(880, 0.08, 'sine', 0.1, 0);
      tone(1320, 0.18, 'sine', 0.1, 0.065);
    },
    buy() {
      tone(523, 0.09, 'triangle', 0.1, 0);
      tone(659, 0.09, 'triangle', 0.1, 0.06);
      tone(784, 0.16, 'triangle', 0.11, 0.12);
    },
    study() {
      tone(440, 0.1, 'sine', 0.08, 0);
      tone(554, 0.1, 'sine', 0.08, 0.07);
      tone(659, 0.14, 'sine', 0.09, 0.14);
    },
    degree() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, i * 0.085));
    },
    food() {
      tone(320, 0.08, 'square', 0.05, 0, 220);
      tone(360, 0.08, 'square', 0.05, 0.09, 250);
    },
    bad() {
      tone(240, 0.18, 'sawtooth', 0.07, 0, 140);
      tone(180, 0.26, 'sawtooth', 0.07, 0.12, 110);
    },
    hex() {
      tone(390, 0.12, 'sawtooth', 0.08, 0, 220);
      tone(310, 0.12, 'sawtooth', 0.08, 0.08, 520);
      tone(210, 0.24, 'sawtooth', 0.09, 0.16, 95);
    },
    bell() {
      tone(660, 0.3, 'sine', 0.1, 0);
      tone(990, 0.35, 'sine', 0.07, 0.02);
    },
    win() {
      [523, 659, 784, 659, 784, 1046].forEach((f, i) => {
        const d = i < 3 ? i * 0.11 : 0.36 + (i - 3) * 0.13;
        tone(f, i === 5 ? 0.55 : 0.18, 'triangle', 0.13, d);
      });
    },
  };
})();
