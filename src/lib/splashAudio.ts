/**
 * Procedural 15-second cinematic Web Audio API soundscape tailored for
 * WahyuDev Tools' opening animation. Zero external MP3 dependencies,
 * silky low-pass filtered Japanese pentatonic swell + resolution chime,
 * and automatic fade-out right as the splash screen finishes.
 */

export interface SplashSoundController {
  start: () => boolean;
  resumeAt: (elapsedSec: number) => boolean;
  stop: (fadeMs?: number) => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  isPlaying: () => boolean;
}

const PENTATONIC_HZ = [261.63, 293.66, 392.0, 440.0, 523.25, 659.25, 783.99]; // C major / Yo pentatonic

export function createSplashSoundscape(totalDurationSec = 15): SplashSoundController {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let started = false;
  let stopped = false;
  let muted = false;
  let scheduledTimers: number[] = [];

  const getAudioContextClass = (): typeof AudioContext | null => {
    if (typeof window === 'undefined') return null;
    return (
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
      null
    );
  };

  const clearScheduled = () => {
    for (const id of scheduledTimers) {
      window.clearTimeout(id);
    }
    scheduledTimers = [];
  };

  const createDelayReverb = (audioCtx: AudioContext, destination: AudioNode) => {
    const delayA = audioCtx.createDelay(1.2);
    delayA.delayTime.value = 0.28;
    const delayB = audioCtx.createDelay(1.2);
    delayB.delayTime.value = 0.43;

    const feedbackA = audioCtx.createGain();
    feedbackA.gain.value = 0.34;
    const feedbackB = audioCtx.createGain();
    feedbackB.gain.value = 0.28;

    const wetFilter = audioCtx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 2600;

    const wetGain = audioCtx.createGain();
    wetGain.gain.value = 0.36;

    const input = audioCtx.createGain();
    input.connect(delayA);
    input.connect(delayB);

    delayA.connect(wetFilter);
    delayB.connect(wetFilter);
    delayA.connect(feedbackA);
    feedbackA.connect(delayB);
    delayB.connect(feedbackB);
    feedbackB.connect(delayA);

    wetFilter.connect(wetGain);
    wetGain.connect(destination);

    return input;
  };

  const playNote = (
    audioCtx: AudioContext,
    dryBus: AudioNode,
    wetBus: AudioNode,
    freq: number,
    when: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = 'sine'
  ) => {
    const osc = audioCtx.createOscillator();
    const oscSub = audioCtx.createOscillator();
    const env = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);

    // Subtle harmonic detune for lush expensive studio tone
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(freq * 1.003, when);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4200, freq * 5.2), when);
    filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.6), when + duration);

    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(peakGain, when + Math.min(0.18, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    osc.connect(filter);
    oscSub.connect(filter);
    filter.connect(env);
    env.connect(dryBus);
    env.connect(wetBus);

    osc.start(when);
    oscSub.start(when);
    osc.stop(when + duration + 0.08);
    oscSub.stop(when + duration + 0.08);
  };

  const buildSequence = (audioCtx: AudioContext, offsetSec: number) => {
    if (!masterGain || stopped) return;

    const now = audioCtx.currentTime;
    const remaining = Math.max(0.5, totalDurationSec - offsetSec);

    const dryBus = audioCtx.createGain();
    dryBus.gain.value = 0.85;
    dryBus.connect(masterGain);

    const wetBus = createDelayReverb(audioCtx, masterGain);

    // 1. Warm velvet sub-bass & fifth atmospheric pad sweeping through the animation
    const padNotes: Array<{ freq: number; gain: number; type: OscillatorType }> = [
      { freq: 65.41, gain: 0.14, type: 'sine' }, // C2
      { freq: 130.81, gain: 0.09, type: 'triangle' }, // C3
      { freq: 196.0, gain: 0.055, type: 'sine' }, // G3
    ];

    const padFilter = audioCtx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.Q.value = 1.2;
    padFilter.frequency.setValueAtTime(220, now);
    padFilter.frequency.exponentialRampToValueAtTime(980, now + Math.max(1, remaining * 0.82));
    padFilter.frequency.exponentialRampToValueAtTime(340, now + remaining);

    const padEnv = audioCtx.createGain();
    padEnv.gain.setValueAtTime(0.0001, now);
    padEnv.gain.linearRampToValueAtTime(0.92, now + Math.min(2.2, remaining * 0.25));
    padEnv.gain.setValueAtTime(0.92, now + Math.max(0.4, remaining - 1.5));
    padEnv.gain.exponentialRampToValueAtTime(0.0001, now + remaining);

    padFilter.connect(padEnv);
    padEnv.connect(dryBus);
    padEnv.connect(wetBus);

    for (const p of padNotes) {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq, now);
      // Gentle slow analog pitch breathe
      osc.detune.setValueAtTime(-3, now);
      osc.detune.linearRampToValueAtTime(3, now + remaining * 0.65);
      osc.detune.linearRampToValueAtTime(0, now + remaining);
      g.gain.value = p.gain;
      osc.connect(g);
      g.connect(padFilter);
      osc.start(now);
      osc.stop(now + remaining + 0.1);
    }

    // 2. Poetic crystalline pentatonic shimmer pulses synchronized to the 15s arc
    const cueTimes: Array<{ t: number; idx: number; dur: number; gain: number }> = [
      { t: 0.35, idx: 0, dur: 2.6, gain: 0.065 },
      { t: 1.55, idx: 2, dur: 2.8, gain: 0.06 },
      { t: 2.9, idx: 4, dur: 2.6, gain: 0.058 },
      { t: 4.35, idx: 3, dur: 2.4, gain: 0.055 },
      { t: 5.7, idx: 5, dur: 2.8, gain: 0.058 },
      { t: 7.2, idx: 2, dur: 2.6, gain: 0.055 },
      { t: 8.65, idx: 4, dur: 2.8, gain: 0.062 },
      { t: 10.1, idx: 5, dur: 2.7, gain: 0.064 },
      { t: 11.45, idx: 6, dur: 2.8, gain: 0.065 },
      { t: 12.6, idx: 4, dur: 2.1, gain: 0.055 },
    ];

    for (const cue of cueTimes) {
      const relative = cue.t - offsetSec;
      if (relative < -0.15) continue;
      const playAt = now + Math.max(0.02, relative);
      playNote(audioCtx, dryBus, wetBus, PENTATONIC_HZ[cue.idx], playAt, cue.dur, cue.gain, 'sine');
    }

    // 3. Soft shimmering luxury completion chime right as progress reaches 100% (~13.85s)
    const resolveAtOffset = Math.max(0.5, totalDurationSec - 1.15);
    const resolveRel = resolveAtOffset - offsetSec;
    if (resolveRel > 0.05) {
      const when = now + resolveRel;
      playNote(audioCtx, dryBus, wetBus, 261.63, when, 1.45, 0.095, 'sine'); // C4
      playNote(audioCtx, dryBus, wetBus, 392.0, when + 0.06, 1.4, 0.075, 'sine'); // G4
      playNote(audioCtx, dryBus, wetBus, 523.25, when + 0.12, 1.5, 0.072, 'sine'); // C5
      playNote(audioCtx, dryBus, wetBus, 659.25, when + 0.18, 1.55, 0.06, 'sine'); // E5
    }
  };

  const ensureContext = (offsetSec: number): boolean => {
    if (stopped) return false;
    const Ctx = getAudioContextClass();
    if (!Ctx) return false;

    try {
      if (!ctx) {
        ctx = new Ctx();
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(muted ? 0.0001 : 0.42, ctx.currentTime);
        masterGain.connect(ctx.destination);
      }

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      if (!started && ctx.state === 'running') {
        started = true;
        buildSequence(ctx, offsetSec);
        return true;
      }

      if (!started && ctx.state !== 'closed') {
        // Queue once it transitions to running
        ctx
          .resume()
          .then(() => {
            if (!started && !stopped && ctx && ctx.state === 'running') {
              started = true;
              buildSequence(ctx, offsetSec);
            }
          })
          .catch(() => {});
        return false;
      }

      return started;
    } catch {
      return false;
    }
  };

  return {
    start: () => ensureContext(0),
    resumeAt: (elapsedSec: number) => ensureContext(elapsedSec),
    setMuted: (nextMuted: boolean) => {
      muted = nextMuted;
      if (ctx && masterGain) {
        try {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
          masterGain.gain.linearRampToValueAtTime(muted ? 0.0001 : 0.42, now + 0.12);
        } catch {
          // ignore
        }
      }
      if (!muted && !started) {
        ensureContext(0);
      }
    },
    isMuted: () => muted,
    isPlaying: () => started && !stopped && ctx?.state === 'running',
    stop: (fadeMs = 680) => {
      if (stopped) return;
      stopped = true;
      clearScheduled();

      if (!ctx || !masterGain) return;
      const audioCtx = ctx;
      const gain = masterGain;
      try {
        const now = audioCtx.currentTime;
        const fadeSec = Math.max(0.08, fadeMs / 1000);
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        window.setTimeout(() => {
          void audioCtx.close().catch(() => {});
        }, Math.round(fadeSec * 1000) + 120);
      } catch {
        void audioCtx.close().catch(() => {});
      }
      ctx = null;
      masterGain = null;
    },
  };
}
