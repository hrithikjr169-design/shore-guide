let audioCtx: AudioContext | null = null;

/**
 * Plays a short maritime distress tone sequence via Web Audio API.
 * Safe no-op if the browser blocks AudioContext before user interaction.
 */
export function playEmergencyTone(kind: "SOS_MANUAL" | "BOAT_DAMAGE_SUSPECTED" | "IMMOBILITY"): void {
  if (typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;

    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const baseFreq = kind === "SOS_MANUAL" ? 880 : kind === "BOAT_DAMAGE_SUSPECTED" ? 740 : 620;
    const pulses = kind === "SOS_MANUAL" ? [0, 0.18, 0.36] : [0, 0.22];

    for (const offset of pulses) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(baseFreq, now + offset);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    }
  } catch {
    // Ignore audio context errors when autoplay is blocked
  }
}
