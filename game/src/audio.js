// All sound is synthesized with WebAudio: no audio files, nothing fetched.
// The whistle, the thump of a kick and the crowd's roar are each a few
// oscillators and a noise buffer. Everything is guarded: in a headless
// screenshot run there may be no audio device at all, and the game must
// still paint its frame.

export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      const length = context.sampleRate;
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(frequency, seconds, type, gainValue, when = 0) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(gainValue, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(ctx.currentTime + when);
      oscillator.stop(ctx.currentTime + when + seconds);
    } catch {
      // Sound is garnish: a failed note never stops the match.
    }
  }

  function noise(seconds, gainValue, filterFrequency) {
    const ctx = ensure();
    if (ctx === null || muted || noiseBuffer === null) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFrequency;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      source.stop(ctx.currentTime + seconds);
    } catch {
      // See tone().
    }
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** A kick: a short low thump. */
    kick() {
      tone(140, 0.09, 'sine', 0.25);
      noise(0.06, 0.12, 900);
    },
    /** A pass: a softer, shorter thump. */
    pass() {
      tone(190, 0.06, 'sine', 0.14);
    },
    /** The crowd erupts: a swell of noise with a rising whistle underneath. */
    cheer() {
      noise(1.8, 0.3, 800);
      tone(660, 0.5, 'sine', 0.05, 0.1);
      tone(880, 0.6, 'sine', 0.05, 0.25);
    },
    /** The referee's whistle: one blast, or three short ones for full time. */
    whistle(blasts = 1) {
      for (let index = 0; index < blasts; index += 1) {
        tone(2350, 0.28, 'square', 0.06, index * 0.38);
        tone(2480, 0.28, 'square', 0.04, index * 0.38);
      }
    },
  };
}
