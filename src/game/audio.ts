/**
 * Synthesized Web Audio API soundscape for Metro Architect.
 * Zero node leaks: master GainNode routing, voice cap, automatic onended disconnection, and clean disposal.
 */

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const MAX_ACTIVE_VOICES = 10;

export class MetroAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private activeVoices = 0;
  private lastDeliverTime = 0;
  private lastWarningTime = 0;
  private lastConnectTime = 0;

  constructor() {
    try {
      const saved = localStorage.getItem('metro_architect_muted');
      if (saved === 'true') this.muted = true;
    } catch {
      // ignore storage errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      if (this.masterGain && this.ctx && this.ctx.state !== 'closed') {
        this.masterGain.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
      }
      localStorage.setItem('metro_architect_muted', String(muted));
    } catch {
      // ignore
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public dispose(): void {
    try {
      if (this.masterGain) {
        this.masterGain.disconnect();
        this.masterGain = null;
      }
      if (this.ctx && this.ctx.state !== 'closed') {
        this.ctx.close().catch(() => {});
      }
      this.ctx = null;
      this.activeVoices = 0;
    } catch {
      // ignore
    }
  }

  private ensureContext(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted) return null;
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return null;
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.setValueAtTime(1, this.ctx.currentTime);
          this.masterGain.connect(this.ctx.destination);
        }
      }
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = null;
        this.masterGain = null;
        return null;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        return null; // Don't pile up scheduled voices while suspended
      }
      if (!this.masterGain) {
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(1, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }
      return { ctx: this.ctx, out: this.masterGain };
    } catch {
      return null;
    }
  }

  /** Plays a single self-cleaning voice that always disconnects all AudioNodes when finished */
  private spawnVoice(opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    freqRampSec?: number;
    delay?: number;
    attackSec: number;
    durationSec: number;
    peakGain: number;
    lowpassStart?: number;
    lowpassEnd?: number;
  }): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;

    try {
      const start = ctx.currentTime + Math.max(0, opts.delay ?? 0);
      const dur = Math.max(0.03, opts.durationSec);
      const attack = Math.min(dur * 0.4, Math.max(0.004, opts.attackSec));
      const stopTime = start + dur + 0.02;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      let filter: BiquadFilterNode | null = null;

      osc.type = opts.type;
      osc.frequency.setValueAtTime(Math.max(40, opts.freqStart), start);
      if (opts.freqEnd && opts.freqEnd > 20) {
        osc.frequency.exponentialRampToValueAtTime(
          opts.freqEnd,
          start + Math.max(0.01, opts.freqRampSec ?? dur)
        );
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, opts.peakGain), start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      if (opts.lowpassStart) {
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(opts.lowpassStart, start);
        if (opts.lowpassEnd) {
          filter.frequency.exponentialRampToValueAtTime(opts.lowpassEnd, start + dur);
        }
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(out);

      this.activeVoices += 1;
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect();
          gain.disconnect();
          if (filter) filter.disconnect();
        } catch {
          // ignore already-disconnected nodes
        }
      };

      osc.onended = cleanup;
      osc.start(start);
      osc.stop(stopTime);
    } catch {
      // audio failure must never affect simulation
    }
  }

  public playLineConnect(stepIndex = 0): void {
    const nowMs = performance.now();
    if (nowMs - this.lastConnectTime < 75) return;
    this.lastConnectTime = nowMs;

    const freq =
      PENTATONIC_HZ[
        ((stepIndex % PENTATONIC_HZ.length) + PENTATONIC_HZ.length) % PENTATONIC_HZ.length
      ];
    this.spawnVoice({
      type: 'sine',
      freqStart: freq,
      attackSec: 0.012,
      durationSec: 0.34,
      peakGain: 0.1,
      lowpassStart: 1400,
      lowpassEnd: 420,
    });
  }

  public playLineSnip(): void {
    this.spawnVoice({
      type: 'triangle',
      freqStart: 320,
      freqEnd: 175,
      freqRampSec: 0.12,
      attackSec: 0.008,
      durationSec: 0.15,
      peakGain: 0.075,
    });
  }

  public playPauseToggle(isPaused: boolean): void {
    this.spawnVoice({
      type: 'sine',
      freqStart: isPaused ? 480 : 620,
      freqEnd: isPaused ? 290 : 780,
      freqRampSec: 0.055,
      attackSec: 0.006,
      durationSec: 0.065,
      peakGain: 0.06,
    });
  }

  public playPassengerDeliver(pitchOffset = 0): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDeliverTime < 190) return;
    this.lastDeliverTime = nowMs;

    const idx = (4 + (pitchOffset % 4) + 4) % PENTATONIC_HZ.length;
    const freq = PENTATONIC_HZ[idx] * 1.5;

    this.spawnVoice({
      type: 'sine',
      freqStart: freq,
      attackSec: 0.01,
      durationSec: 0.25,
      peakGain: 0.03,
    });
  }

  public playUpgradePlace(): void {
    [329.63, 493.88].forEach((freq, i) => {
      this.spawnVoice({
        type: 'sine',
        freqStart: freq,
        delay: i * 0.045,
        attackSec: 0.015,
        durationSec: 0.3,
        peakGain: 0.055,
      });
    });
  }

  public playHubActivated(): void {
    [293.66, 440.0, 587.33].forEach((freq, i) => {
      this.spawnVoice({
        type: 'triangle',
        freqStart: freq,
        delay: i * 0.055,
        attackSec: 0.02,
        durationSec: 0.42,
        peakGain: 0.07,
        lowpassStart: 1600,
      });
    });
  }

  public playDraftChime(): void {
    [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
      this.spawnVoice({
        type: 'sine',
        freqStart: freq,
        delay: i * 0.06,
        attackSec: 0.02,
        durationSec: 0.48,
        peakGain: 0.05,
      });
    });
  }

  public playCongestionPulse(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastWarningTime < 2400) return;
    this.lastWarningTime = nowMs;

    this.spawnVoice({
      type: 'sine',
      freqStart: 164.81,
      freqEnd: 146.83,
      freqRampSec: 0.45,
      attackSec: 0.06,
      durationSec: 0.48,
      peakGain: 0.07,
    });
  }

  public playGameOver(): void {
    [220.0, 261.63, 329.63].forEach((freq, i) => {
      this.spawnVoice({
        type: 'triangle',
        freqStart: freq,
        delay: i * 0.08,
        attackSec: 0.04,
        durationSec: 0.95,
        peakGain: 0.055,
        lowpassStart: 600,
      });
    });
  }
}

