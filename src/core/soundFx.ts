let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioContextClass();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  frequency: number,
  durationMs: number,
  type: OscillatorType,
  gainPeak: number,
  delayMs: number
) {
  const startTime = ctx.currentTime + delayMs / 1000;
  const endTime = startTime + Math.max(0.05, durationMs / 1000);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(endTime + 0.03);
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.16,
  delayMs = 0
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          scheduleTone(ctx, frequency, durationMs, type, gainPeak, delayMs);
        })
        .catch(() => {
          // Abaikan jika browser memblokir autoplay audio
        });
      return;
    }
    scheduleTone(ctx, frequency, durationMs, type, gainPeak, delayMs);
  } catch {
    // Abaikan jika browser memblokir autoplay audio
  }
}

export const soundFx = {
  click(enabled: boolean) {
    if (!enabled) return;
    playTone(587.33, 95, 'triangle', 0.14);
  },
  correct(enabled: boolean) {
    if (!enabled) return;
    playTone(523.25, 130, 'triangle', 0.16, 0);
    playTone(659.25, 150, 'triangle', 0.16, 95);
    playTone(783.99, 220, 'sine', 0.18, 190);
  },
  wrong(enabled: boolean) {
    if (!enabled) return;
    playTone(280, 150, 'sawtooth', 0.09, 0);
    playTone(220, 200, 'sawtooth', 0.09, 125);
  },
  claim(enabled: boolean) {
    if (!enabled) return;
    playTone(587.33, 120, 'triangle', 0.15, 0);
    playTone(880, 240, 'sine', 0.18, 95);
  },
  victory(enabled: boolean) {
    if (!enabled) return;
    playTone(523.25, 130, 'triangle', 0.16, 0);
    playTone(659.25, 130, 'triangle', 0.16, 105);
    playTone(783.99, 140, 'triangle', 0.16, 210);
    playTone(1046.5, 320, 'sine', 0.2, 320);
  },
};
