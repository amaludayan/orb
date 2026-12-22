import type { AudioSourceType, OrbState } from './presets';

export interface AudioMetrics {
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  beat: number;
}

export class OrbAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private fileSource: MediaElementAudioSourceNode | null = null;
  private fileUrl: string | null = null;

  private synthGain: GainNode | null = null;
  private synthOscs: OscillatorNode[] = [];
  private synthLfo: OscillatorNode | null = null;
  private synthFilter: BiquadFilterNode | null = null;
  private synthTimer: number | null = null;

  private sourceType: AudioSourceType = 'off';
  private activeMode: OrbState = 'speaking';

  private smoothedBass = 0;
  private smoothedMid = 0;
  private smoothedTreble = 0;
  private smoothedEnergy = 0;
  private beatPulse = 0;
  private prevBass = 0;

  private synthPhase = 0;
  private fileName = '';

  public getSourceType(): AudioSourceType {
    return this.sourceType;
  }

  public getFileName(): string {
    return this.fileName;
  }

  public setMode(mode: OrbState): void {
    this.activeMode = mode;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }
    return this.ctx;
  }

  public stopAll(): void {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    for (const osc of this.synthOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.synthOscs = [];
    if (this.synthLfo) {
      try {
        this.synthLfo.stop();
        this.synthLfo.disconnect();
      } catch {
        // Ignore
      }
      this.synthLfo = null;
    }
    if (this.synthFilter) {
      this.synthFilter.disconnect();
      this.synthFilter = null;
    }
    if (this.synthGain) {
      this.synthGain.disconnect();
      this.synthGain = null;
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // Ignore if not connected
      }
    }
    this.sourceType = 'off';
  }

  public async startMic(): Promise<void> {
    this.stopAll();
    const ctx = this.ensureContext();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone input is not supported in this browser.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });
    this.micStream = stream;
    this.micSource = ctx.createMediaStreamSource(stream);
    if (this.analyser) {
      this.micSource.connect(this.analyser);
    }
    this.sourceType = 'mic';
  }

  public startSynth(): void {
    this.stopAll();
    const ctx = this.ensureContext();
    if (!this.analyser) return;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.45);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    filter.Q.value = 3.2;

    const baseFreqs = [110, 164.81, 220, 329.63]; // Warm A2-E3-A3-E4 ambient chord
    const oscs: OscillatorNode[] = baseFreqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : idx % 2 === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.55 : idx === 1 ? 0.28 : idx === 2 ? 0.22 : 0.12;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      return osc;
    });

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.42;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    filter.connect(masterGain);
    masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.synthGain = masterGain;
    this.synthOscs = oscs;
    this.synthLfo = lfo;
    this.synthFilter = filter;
    this.sourceType = 'synth';

    // Gentle melodic modulation reacting to current orb mode
    const chordBank = [
      [110, 164.81, 220, 329.63],
      [98, 146.83, 196, 293.66],
      [130.81, 196, 261.63, 392],
      [123.47, 185, 246.94, 369.99],
    ];
    let step = 0;

    this.synthTimer = window.setInterval(() => {
      if (!this.ctx || !this.synthGain || !this.synthFilter || !this.synthLfo) return;
      const now = this.ctx.currentTime;
      this.synthPhase += 1;
      const mode = this.activeMode;

      const targetVol =
        mode === 'static'
          ? 0.04
          : mode === 'idle'
          ? 0.11
          : mode === 'hearing'
          ? 0.14
          : mode === 'speaking'
          ? 0.2
          : mode === 'thinking'
          ? 0.16
          : 0.24;

      const wave =
        mode === 'speaking'
          ? 0.5 + 0.5 * Math.sin(this.synthPhase * 2.1) * Math.sin(this.synthPhase * 0.7)
          : mode === 'alert'
          ? this.synthPhase % 2 === 0 ? 1.0 : 0.35
          : 0.65 + 0.35 * Math.sin(this.synthPhase * 0.9);

      this.synthGain.gain.setTargetAtTime(Math.max(0.02, targetVol * wave), now, 0.08);
      const baseCut =
        mode === 'static' ? 320 : mode === 'idle' ? 520 : mode === 'hearing' ? 780 : mode === 'speaking' ? 1250 : mode === 'thinking' ? 980 : 1800;
      this.synthFilter.frequency.setTargetAtTime(baseCut + wave * 520, now, 0.1);
      this.synthLfo.frequency.setTargetAtTime(
        mode === 'static' ? 0.12 : mode === 'idle' ? 0.35 : mode === 'thinking' ? 1.4 : mode === 'alert' ? 3.2 : 0.9,
        now,
        0.15
      );

      if (this.synthPhase % 6 === 0) {
        step = (step + 1) % chordBank.length;
        const chord = chordBank[step];
        this.synthOscs.forEach((osc, i) => {
          osc.frequency.setTargetAtTime(chord[i], now, 0.25);
        });
      }
    }, 180);
  }

  public async loadFile(file: File): Promise<void> {
    this.stopAll();
    const ctx = this.ensureContext();
    if (!this.analyser) return;

    if (this.fileUrl) {
      URL.revokeObjectURL(this.fileUrl);
    }
    this.fileUrl = URL.createObjectURL(file);
    this.fileName = file.name;

    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.loop = true;
      this.audioEl.crossOrigin = 'anonymous';
    }
    this.audioEl.src = this.fileUrl;

    if (!this.fileSource) {
      this.fileSource = ctx.createMediaElementSource(this.audioEl);
      this.fileSource.connect(this.analyser);
    }
    this.analyser.connect(ctx.destination);

    await this.audioEl.play();
    this.sourceType = 'file';
  }

  public sample(elapsed: number, dt: number, cadenceEnergy: number, cadenceBurst: number, out: AudioMetrics): void {
    const smoothRate = 1 - Math.exp(-Math.min(dt, 0.1) * 10);
    let rawBass = 0;
    let rawMid = 0;
    let rawTreble = 0;

    if (this.sourceType !== 'off' && this.analyser && this.freqData) {
      this.analyser.getByteFrequencyData(this.freqData);
      const len = this.freqData.length;

      let bSum = 0;
      let mSum = 0;
      let tSum = 0;
      const bEnd = Math.floor(len * 0.1);
      const mEnd = Math.floor(len * 0.42);
      const tEnd = Math.floor(len * 0.85);

      for (let i = 0; i < bEnd; i++) bSum += this.freqData[i];
      for (let i = bEnd; i < mEnd; i++) mSum += this.freqData[i];
      for (let i = mEnd; i < tEnd; i++) tSum += this.freqData[i];

      rawBass = (bSum / Math.max(1, bEnd)) / 255;
      rawMid = (mSum / Math.max(1, mEnd - bEnd)) / 255;
      rawTreble = (tSum / Math.max(1, tEnd - mEnd)) / 255;

      // Subtle boost so microphone speech looks expressive
      if (this.sourceType === 'mic') {
        rawBass = Math.min(1, rawBass * 1.45);
        rawMid = Math.min(1, rawMid * 1.65);
        rawTreble = Math.min(1, rawTreble * 1.9);
      }
    } else {
      // Natural silent cadence matching the active mode so Speaking/Hearing/Alert feel alive immediately
      const env1 = 0.5 + 0.5 * Math.sin(elapsed * 2.3);
      const env2 = 0.5 + 0.5 * Math.sin(elapsed * 5.7 + 1.2);
      const env3 = 0.5 + 0.5 * Math.cos(elapsed * 8.9 + 0.4);
      const speechGate = Math.pow(Math.max(0, Math.sin(elapsed * 1.35) * 0.65 + 0.42), 1.6);

      rawBass = cadenceEnergy * (0.45 + 0.55 * env1) + cadenceBurst * 0.25 * speechGate;
      rawMid = cadenceEnergy * (0.35 + 0.65 * env2 * speechGate) + cadenceBurst * 0.35 * env1 * env2;
      rawTreble = cadenceEnergy * (0.25 + 0.75 * env3 * speechGate) + cadenceBurst * 0.28 * env3;
    }

    this.smoothedBass += (rawBass - this.smoothedBass) * smoothRate;
    this.smoothedMid += (rawMid - this.smoothedMid) * smoothRate;
    this.smoothedTreble += (rawTreble - this.smoothedTreble) * smoothRate;

    const rawEnergy = this.smoothedBass * 0.45 + this.smoothedMid * 0.38 + this.smoothedTreble * 0.17;
    this.smoothedEnergy += (rawEnergy - this.smoothedEnergy) * smoothRate;

    const bassJump = rawBass - this.prevBass;
    this.prevBass = rawBass;
    if (bassJump > 0.08) {
      this.beatPulse = Math.min(1, this.beatPulse + bassJump * 2.2);
    }
    this.beatPulse *= Math.exp(-Math.min(dt, 0.1) * 6.5);

    out.bass = this.smoothedBass;
    out.mid = this.smoothedMid;
    out.treble = this.smoothedTreble;
    out.energy = this.smoothedEnergy;
    out.beat = this.beatPulse;
  }

  public dispose(): void {
    this.stopAll();
    if (this.fileUrl) {
      URL.revokeObjectURL(this.fileUrl);
      this.fileUrl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.freqData = null;
  }
}
