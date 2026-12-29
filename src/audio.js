import { assetUrl } from './assetUrl.js';

/**
 * 柔和耐听的程序化 Web Audio 引擎（无刺耳高频啸叫）
 * - Tesla Model 3 (EV)：极轻柔低沉磁浮微嗡（68–185Hz 低通），以雨声、风噪与湿地胎噪为主
 * - 其余 5 台燃油车：削去尖锐锯齿谐波，补厚次低频+低中频排气浑厚感 + 柔和低频泄压声
 * - 全局主总线加设暖声低通滤波（3400Hz）与动态压缩，长时间刷圈不吵不刺耳
 */
function makeWarmDriveCurve(amount = 1.25) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // 温和三阶软饱和，产生温暖偶/奇低次谐波而非刺耳方波削顶
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

function makeBrownPinkNoiseBuffer(ctx, seconds = 3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let lastOut = 0;
  let seed = 92173;
  for (let i = 0; i < len; i++) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    // 轻度一阶平滑，消除极端尖锐高频沙砾感
    lastOut = lastOut * 0.35 + pink * 0.65;
    data[i] = Math.max(-1, Math.min(1, lastOut));
  }
  return buffer;
}

const DEFAULT_PROFILE = {
  kind: 'i4',
  baseHz: 54,
  maxHz: 132,
  drive: 1.32,
  cutoffBase: 220,
  cutoffSpan: 440,
  ratios: [0.5, 1.0, 1.5, 2.0],
  amounts: [0.34, 0.28, 0.14, 0.08],
  turbo: 0.35,
  bovStrength: 0.5,
};

/** 归一化各车型发声参数，确保所有车型都在浑厚、耐听、零高频刺耳区间 */
function normalizeProfile(raw = {}) {
  const kind = raw.kind || 'i4';
  if (kind === 'ev') {
    return {
      kind: 'ev',
      baseHz: 68,
      maxHz: 178,
      drive: 1.0,
      cutoffBase: 220,
      cutoffSpan: 150,
      ratios: [0.5, 1.0, 1.5, 2.0],
      amounts: [0, 0, 0, 0],
      turbo: 0,
      bovStrength: 0,
    };
  }
  const presets = {
    i4:     { baseHz: 54, maxHz: 134, drive: 1.32, cutoffBase: 210, cutoffSpan: 420, ratios: [0.5, 1.0, 1.005, 2.0], amounts: [0.34, 0.28, 0.14, 0.08], turbo: 0.35, bovStrength: 0.5 },
    rotary: { baseHz: 66, maxHz: 162, drive: 1.35, cutoffBase: 250, cutoffSpan: 480, ratios: [0.5, 1.0, 1.5, 2.0],   amounts: [0.28, 0.28, 0.18, 0.09], turbo: 0.55, bovStrength: 0.72 },
    v6:     { baseHz: 48, maxHz: 122, drive: 1.30, cutoffBase: 195, cutoffSpan: 390, ratios: [0.5, 1.0, 1.5, 2.0],   amounts: [0.38, 0.28, 0.15, 0.07], turbo: 0.50, bovStrength: 0.65 },
    v12:    { baseHz: 38, maxHz: 98,  drive: 1.18, cutoffBase: 165, cutoffSpan: 310, ratios: [0.5, 1.0, 1.5, 2.0],   amounts: [0.42, 0.26, 0.14, 0.06], turbo: 0.25, bovStrength: 0.32 },
    v8:     { baseHz: 43, maxHz: 118, drive: 1.38, cutoffBase: 190, cutoffSpan: 390, ratios: [0.5, 1.0, 1.25, 1.99], amounts: [0.40, 0.30, 0.16, 0.08], turbo: 0.22, bovStrength: 0.40 },
  };
  return { ...DEFAULT_PROFILE, ...(presets[kind] || presets.i4), kind };
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.masterWarmLpf = null;
    this.sfxBus = null;
    this.tunnelWetGain = null;
    this.compressor = null;
    this.noiseBuffer = null;

    this.engineOscs = [];
    this.engineShaper = null;
    this.engineFilter = null;
    this.engineLowShelf = null;
    this.engineGain = null;

    this.evOscSub = null;
    this.evOscHum = null;
    this.evFilter = null;
    this.evGain = null;

    this.rainFilter = null;
    this.rainGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.tireFilterA = null;
    this.tireFilterB = null;
    this.tireGain = null;
    this.rollFilter = null;
    this.rollGain = null;
    this.sprayGain = null;
    this.gutterGain = null;
    this.nitroFilter = null;
    this.nitroGain = null;
    this.pulseOsc = null;
    this.pulseGain = null;

    this.profile = normalizeProfile(DEFAULT_PROFILE);
    this.lastGear = 1;
    this.lastGas = 0;
    this.boostPressure = 0;
    this.scrapeCooldown = 0;
    this.lastUpdateT = 0;
    this.pulsePhase = 0;
    this.rhythmMode = false;
    this.lastBeatIndex = -1;
    this.bpm = 127.0;
    this.beatPeriod = 60 / this.bpm;
    this.beatOffset = 0.1323; // 实测《Tokyo Drift》精确首拍相位
    this.bgmEnabled = true;
    this.bgmEl = null;
    this.bgmSource = null;
    this.bgmGain = null;
    this.bgmAnalyser = null;
    this.bgmFreqData = null;
    this.bgmNeedsUnlock = false;
    this.menuAmbient = true;
    this.onBgmStateChange = null;
    this.lastTargets = {};
  }

  getDiagnostics() {
    return {
      kind: this.profile.kind,
      baseHz: this.profile.baseHz,
      maxHz: this.profile.maxHz,
      maxCutoffHz: this.profile.cutoffBase + this.profile.cutoffSpan,
      masterLpfHz: 3200,
      bpm: this.bpm,
      beatOffset: this.beatOffset,
      bgmEnabled: this.bgmEnabled,
      bgmPlaying: !!(this.bgmEl && !this.bgmEl.paused),
      bgmNeedsUnlock: this.bgmNeedsUnlock,
      menuAmbient: this.menuAmbient,
      bgmTime: this.bgmEl ? Number(this.bgmEl.currentTime.toFixed(2)) : 0,
      bgmReadyState: this.bgmEl ? this.bgmEl.readyState : 0,
      lastTargets: { ...this.lastTargets },
    };
  }

  _notifyBgmChange() {
    if (typeof this.onBgmStateChange === 'function') {
      try { this.onBgmStateChange(); } catch {}
    }
  }

  _targetBgmLevel() {
    if (this.muted || !this.bgmEnabled) return 0;
    return this.menuAmbient ? 0.34 : 0.46;
  }

  ensureBgmElement() {
    if (this.bgmEl) return this.bgmEl;
    try {
      const bgm = new Audio(assetUrl('audio/bgm-tokyo-drift.mp3'));
      bgm.loop = true;
      bgm.preload = 'auto';
      bgm.crossOrigin = 'anonymous';
      bgm.volume = this._targetBgmLevel();
      this.bgmEl = bgm;
    } catch {}
    return this.bgmEl;
  }

  /** 将已存在的 <audio> 一次性无缝接入 WebAudio（仅在 AudioContext 运行时接入，避免被挂起静音） */
  _attachBgmToContext() {
    if (!this.ctx || !this.compressor || this.bgmSource) return;
    if (this.ctx.state !== 'running') return;
    const bgm = this.ensureBgmElement();
    if (!bgm) return;
    try {
      this.bgmSource = this.ctx.createMediaElementSource(bgm);
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this._targetBgmLevel();
      this.bgmAnalyser = this.ctx.createAnalyser();
      this.bgmAnalyser.fftSize = 256;
      this.bgmAnalyser.smoothingTimeConstant = 0.72;
      this.bgmFreqData = new Uint8Array(this.bgmAnalyser.frequencyBinCount);
      this.bgmSource.connect(this.bgmGain).connect(this.bgmAnalyser).connect(this.compressor);
      // 接入 WebAudio 后由 bgmGain 统一控量，元素本身设为满幅避免双重衰减
      bgm.volume = 1;
    } catch {}
  }

  /** 刚进游戏（主菜单/车库界面）即立即尝试自动播放 BGM，拦截时自动等待首次交互秒开 */
  bootEarlyBgm() {
    const bgm = this.ensureBgmElement();
    if (!bgm || !this.bgmEnabled || this.muted) return;
    bgm.volume = this.bgmSource ? 1 : this._targetBgmLevel();
    const p = bgm.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.bgmNeedsUnlock = false;
        this._notifyBgmChange();
      }).catch(() => {
        this.bgmNeedsUnlock = true;
        this._notifyBgmChange();
      });
    }
  }

  /** 首次用户交互解锁播放（菜单点任意按钮/选车/按键即无缝出声，且不误发引擎轰鸣） */
  unlockBgm() {
    if (!this.bgmEnabled || this.muted) return;
    const bgm = this.ensureBgmElement();
    if (!bgm) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => this._attachBgmToContext()).catch(() => {});
    } else if (this.ctx && this.ctx.state === 'running') {
      this._attachBgmToContext();
    }
    bgm.volume = this.bgmSource ? 1 : this._targetBgmLevel();
    const p = bgm.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.bgmNeedsUnlock = false;
        this._notifyBgmChange();
      }).catch(() => {
        this.bgmNeedsUnlock = true;
        this._notifyBgmChange();
      });
    }
  }

  /** 切换车库菜单态 / 赛道行驶态：车库静掉引擎与路噪，保持 BGM 连续不断 */
  setMenuAmbient(inMenu) {
    this.menuAmbient = !!inMenu;
    const targetBgm = this._targetBgmLevel();
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(targetBgm, this.ctx.currentTime, 0.14);
    } else if (this.bgmEl) {
      this.bgmEl.volume = targetBgm;
    }
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.sfxBus) {
        this.sfxBus.gain.setTargetAtTime(this.menuAmbient ? 0 : 1, t, 0.08);
      }
      if (this.rainGain && this.menuAmbient) {
        this.rainGain.gain.setTargetAtTime(0.04, t, 0.15);
      }
    }
  }

  setRhythmMode(enabled) {
    this.rhythmMode = !!enabled;
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = !!enabled;
    const target = this._targetBgmLevel();
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
    const bgm = this.ensureBgmElement();
    if (bgm) {
      if (!this.bgmEnabled) {
        bgm.pause();
        this.bgmNeedsUnlock = false;
      } else if (!this.muted) {
        bgm.volume = this.bgmSource ? 1 : target;
        bgm.play().then(() => {
          this.bgmNeedsUnlock = false;
          this._notifyBgmChange();
        }).catch(() => {
          this.bgmNeedsUnlock = true;
          this._notifyBgmChange();
        });
      }
    }
    this._notifyBgmChange();
  }

  startBgm(restart = false) {
    const bgm = this.ensureBgmElement();
    if (!bgm) return;
    if (restart) {
      try { bgm.currentTime = 0; } catch {}
    }
    if (this.ctx && this.ctx.state === 'running') {
      this._attachBgmToContext();
    }
    if (this.bgmEnabled && !this.muted) {
      bgm.volume = this.bgmSource ? 1 : this._targetBgmLevel();
      const p = bgm.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this.bgmNeedsUnlock = false;
          this._notifyBgmChange();
        }).catch(() => {
          this.bgmNeedsUnlock = true;
          this._notifyBgmChange();
        });
      }
    }
  }

  pauseBgm() {
    if (this.bgmEl && !this.bgmEl.paused) {
      this.bgmEl.pause();
    }
  }

  /** 精准 127 BPM 节拍相位：优先锁死在正在播放的《Tokyo Drift》BGM 真实时间轴上 */
  getBeatPhase() {
    let t;
    if (this.bgmEl && !this.bgmEl.paused && this.bgmEl.currentTime > 0) {
      t = this.bgmEl.currentTime - this.beatOffset;
    } else {
      t = this.ctx ? this.ctx.currentTime : performance.now() / 1000;
    }
    const raw = (t / this.beatPeriod) % 1;
    return raw < 0 ? raw + 1 : raw;
  }

  /** 从 BGM AnalyserNode 读取实时重鼓点低频能量 [0..1] */
  getBassEnergy() {
    if (!this.bgmAnalyser || !this.bgmFreqData || !this.bgmEl || this.bgmEl.paused) return 0;
    this.bgmAnalyser.getByteFrequencyData(this.bgmFreqData);
    let sum = 0;
    for (let i = 1; i <= 6; i++) sum += this.bgmFreqData[i];
    return Math.min(1, sum / (6 * 210));
  }

  getBeatDeltaMs() {
    const phase = this.getBeatPhase();
    const dist = Math.min(phase, 1 - phase);
    return dist * this.beatPeriod * 1000;
  }

  playBeatConfirm(isPerfect = true) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = isPerfect ? [523.25, 659.25, 783.99] : [440, 587.33];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.025);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.025);
      g.gain.linearRampToValueAtTime((isPerfect ? 0.12 : 0.08) * (1 - i * 0.18), t + i * 0.025 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.025 + 0.22);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.025);
      osc.stop(t + i * 0.025 + 0.24);
    });
  }

  playBeatKick(isDownbeat = false) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 118 : 98, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(isDownbeat ? 0.2 : 0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  setCarProfile(profile) {
    this.profile = normalizeProfile(profile);
    if (this.engineShaper) {
      this.engineShaper.curve = makeWarmDriveCurve(this.profile.drive);
    }
    if (this.engineOscs.length) {
      this.engineOscs.forEach((item, idx) => {
        item.ratio = this.profile.ratios[idx] ?? 1;
        item.gain.gain.value = this.profile.kind === 'ev' ? 0 : (this.profile.amounts[idx] ?? 0.12);
      });
    }
  }

  start() {
    if (this.ctx) {
      this.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = (this.ctx = new AudioCtx());
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 22;
    this.compressor.ratio.value = 5;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.18;
    this.compressor.connect(ctx.destination);

    // 全局暖声低通滤波器：切掉所有 >3200Hz 刺耳尖啸与合成毛刺，久听不累
    this.masterWarmLpf = ctx.createBiquadFilter();
    this.masterWarmLpf.type = 'lowpass';
    this.masterWarmLpf.frequency.value = 3200;
    this.masterWarmLpf.Q.value = 0.5;
    this.masterWarmLpf.connect(this.compressor);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.34;
    this.master.connect(this.masterWarmLpf);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.menuAmbient ? 0 : 1;
    this.sfxBus.connect(this.master);

    // 柔和隧道低频混响支路
    const delay = ctx.createDelay(0.25);
    delay.delayTime.value = 0.065;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 820;
    this.tunnelWetGain = ctx.createGain();
    this.tunnelWetGain.gain.value = 0;

    this.sfxBus.connect(delay);
    delay.connect(echoLp);
    echoLp.connect(fb);
    fb.connect(delay);
    echoLp.connect(this.tunnelWetGain);
    this.tunnelWetGain.connect(this.master);

    // 1. 浑厚低中频燃油引擎（全三角/正弦低次谐波 + 温暖低频搁架增益 + 严格低通）
    this.engineShaper = ctx.createWaveShaper();
    this.engineShaper.curve = makeWarmDriveCurve(this.profile.drive);
    this.engineShaper.oversample = '2x';

    this.engineLowShelf = ctx.createBiquadFilter();
    this.engineLowShelf.type = 'lowshelf';
    this.engineLowShelf.frequency.value = 160;
    this.engineLowShelf.gain.value = 6.5;

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 340;
    this.engineFilter.Q.value = 0.9;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.22;

    this.engineShaper
      .connect(this.engineLowShelf)
      .connect(this.engineFilter)
      .connect(this.engineGain)
      .connect(this.sfxBus);

    // 放弃刺耳双锯齿：改用 sine(次低频排气浑厚) + triangle(饱满主频) + triangle(暖中频) + sine(平滑倍频)
    const oscTypes = ['sine', 'triangle', 'triangle', 'sine'];
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscTypes[i];
      osc.frequency.value = 54 * this.profile.ratios[i];
      gain.gain.value = this.profile.kind === 'ev' ? 0 : this.profile.amounts[i];
      osc.connect(gain).connect(this.engineShaper);
      osc.start();
      this.engineOscs.push({ osc, gain, ratio: this.profile.ratios[i] });
    }

    // 1b. Tesla Model 3 专属：极轻柔低沉磁浮电机微嗡（纯低频正弦 + 340Hz 深度低通，绝无刺耳高频！）
    this.evOscSub = ctx.createOscillator();
    this.evOscSub.type = 'sine';
    this.evOscSub.frequency.value = 72;
    this.evOscHum = ctx.createOscillator();
    this.evOscHum.type = 'sine';
    this.evOscHum.frequency.value = 108;
    const evHumSubGain = ctx.createGain();
    evHumSubGain.gain.value = 0.35;

    this.evFilter = ctx.createBiquadFilter();
    this.evFilter.type = 'lowpass';
    this.evFilter.frequency.value = 260;
    this.evFilter.Q.value = 0.7;

    this.evGain = ctx.createGain();
    this.evGain.gain.value = 0;

    this.evOscSub.connect(this.evFilter);
    this.evOscHum.connect(evHumSubGain).connect(this.evFilter);
    this.evFilter.connect(this.evGain).connect(this.sfxBus);
    this.evOscSub.start();
    this.evOscHum.start();

    this.noiseBuffer = makeBrownPinkNoiseBuffer(ctx, 3);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    noiseSrc.loop = true;

    // 2. 柔润雨夜氛围底噪（温和低通，久听极舒适）
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'lowpass';
    this.rainFilter.frequency.value = 1350;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.16;
    noiseSrc.connect(this.rainFilter).connect(this.rainGain).connect(this.master);

    // 3. 空气风噪（Model 3 电车高速听感核心之一）
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.025;
    noiseSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);

    // 4. 路面滚动胎噪（真实沉稳胎压滚过湿柏油的沙沙低中频，尤其让 Model 3 质感逼真！）
    this.rollFilter = ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 240;
    this.rollFilter.Q.value = 0.7;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0.03;
    noiseSrc.connect(this.rollFilter).connect(this.rollGain).connect(this.master);

    // 5. 柔和湿滑漂移胎啸（降频降 Q，告别尖锐啸叫）
    this.tireFilterA = ctx.createBiquadFilter();
    this.tireFilterA.type = 'bandpass';
    this.tireFilterA.frequency.value = 540;
    this.tireFilterA.Q.value = 2.4;
    this.tireFilterB = ctx.createBiquadFilter();
    this.tireFilterB.type = 'bandpass';
    this.tireFilterB.frequency.value = 960;
    this.tireFilterB.Q.value = 2.6;
    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0;
    noiseSrc.connect(this.tireFilterA).connect(this.tireGain);
    noiseSrc.connect(this.tireFilterB).connect(this.tireGain);
    this.tireGain.connect(this.sfxBus);

    // 6. 湿地水雾飞溅声（温和限频 1800Hz 附近而非尖利高频）
    const sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = 'bandpass';
    sprayFilter.frequency.value = 1650;
    sprayFilter.Q.value = 0.85;
    this.sprayGain = ctx.createGain();
    this.sprayGain.gain.value = 0;
    noiseSrc.connect(sprayFilter).connect(this.sprayGain).connect(this.master);

    // 7. 排水渠低沉共振
    const gutterFilter = ctx.createBiquadFilter();
    gutterFilter.type = 'bandpass';
    gutterFilter.frequency.value = 165;
    gutterFilter.Q.value = 1.6;
    this.gutterGain = ctx.createGain();
    this.gutterGain.gain.value = 0;
    noiseSrc.connect(gutterFilter).connect(this.gutterGain).connect(this.sfxBus);

    // 8. 氮气低沉气流推背声（温暖低通气流轰鸣，不刺耳）
    this.nitroFilter = ctx.createBiquadFilter();
    this.nitroFilter.type = 'lowpass';
    this.nitroFilter.frequency.value = 360;
    this.nitroFilter.Q.value = 1.4;
    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;
    noiseSrc.connect(this.nitroFilter).connect(this.nitroGain).connect(this.sfxBus);

    // 9. 暗色低音律动（连击 ×2.2 以上浮现）
    this.pulseOsc = ctx.createOscillator();
    this.pulseOsc.type = 'sine';
    this.pulseOsc.frequency.value = 55;
    const pulseLp = ctx.createBiquadFilter();
    pulseLp.type = 'lowpass';
    pulseLp.frequency.value = 180;
    this.pulseGain = ctx.createGain();
    this.pulseGain.gain.value = 0;
    this.pulseOsc.connect(pulseLp).connect(this.pulseGain).connect(this.master);
    this.pulseOsc.start();

    noiseSrc.start();

    // 10. 真实《Tokyo Drift》MP3 BGM 播放器 + 低频重鼓点实时分析器（复用预加载实例，绝不中断）
    this.ensureBgmElement();
    if (ctx.state === 'running') {
      this._attachBgmToContext();
    } else {
      ctx.resume().then(() => this._attachBgmToContext()).catch(() => {});
    }

    this.lastUpdateT = ctx.currentTime;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.06);
    }
    const targetBgm = this._targetBgmLevel();
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(targetBgm, this.ctx.currentTime, 0.06);
    } else if (this.bgmEl) {
      this.bgmEl.volume = targetBgm;
      if (muted) this.bgmEl.pause();
      else if (this.bgmEnabled) this.bgmEl.play().catch(() => {});
    }
    this._notifyBgmChange();
  }

  setEnvironment({ inTunnel = false, comboMul = 1, playing = false } = {}) {
    if (!this.ctx || !this.tunnelWetGain) return;
    const t = this.ctx.currentTime;
    const isEv = this.profile.kind === 'ev';
    this.tunnelWetGain.gain.setTargetAtTime(inTunnel ? 0.3 : 0, t, 0.16);
    const rainTarget = !playing ? 0.04 : inTunnel ? 0.04 : (isEv ? 0.22 : 0.15);
    this.rainGain.gain.setTargetAtTime(rainTarget, t, 0.18);
    if (this.rainFilter) {
      this.rainFilter.frequency.setTargetAtTime(inTunnel ? 380 : 1350, t, 0.18);
    }

    const bgmActive = !!(this.bgmEl && !this.bgmEl.paused && this.bgmEnabled && !this.muted);
    // 仅在 BGM 未开启时用轻柔合成节拍器兜底，BGM 播放时 100% 让位给原曲鼓点！
    if (playing && this.rhythmMode && !bgmActive) {
      const idx = Math.floor(t / this.beatPeriod);
      if (idx !== this.lastBeatIndex) {
        this.lastBeatIndex = idx;
        this.playBeatKick(idx % 4 === 0);
      }
    }

    if (playing && !bgmActive && (comboMul >= 2.2 || this.rhythmMode)) {
      this.pulsePhase = (t / this.beatPeriod) % 1;
      const env = Math.pow(Math.max(0, 1 - this.pulsePhase * 2.2), 2);
      const level = Math.min(0.08, 0.045 + Math.max(0, comboMul - 2.2) * 0.01) * env;
      const note = Math.floor(t / (this.beatPeriod * 4)) % 2 === 0 ? 55 : 49;
      this.pulseOsc.frequency.setTargetAtTime(note, t, 0.02);
      this.pulseGain.gain.setTargetAtTime(level, t, 0.03);
    } else {
      this.pulseGain.gain.setTargetAtTime(0, t, 0.14);
    }
  }

  update(speed, gas, drift, gear, boost, rpmNorm = null) {
    if (!this.ctx || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.001, t - this.lastUpdateT));
    this.lastUpdateT = t;

    const norm = rpmNorm !== null ? rpmNorm : Math.min(1, ((speed % 42) / 42) * 0.85 + 0.15);
    const pr = this.profile;
    const speedFactor = Math.min(1, speed / 180);

    if (pr.kind === 'ev') {
      // Tesla Model 3：极轻柔低沉磁浮微嗡（68–178Hz），绝无刺耳高频；以柔和雨声/风噪/滚胎噪为主
      const baseEv = pr.baseHz + speedFactor * (pr.maxHz - pr.baseHz) + (boost ? 18 : 0);
      const evCutoff = pr.cutoffBase + speedFactor * pr.cutoffSpan + (boost ? 60 : 0);
      this.evOscSub.frequency.setTargetAtTime(baseEv, t, 0.07);
      this.evOscHum.frequency.setTargetAtTime(baseEv * 1.498, t, 0.07);
      this.evFilter.frequency.setTargetAtTime(evCutoff, t, 0.08);
      const evVol = 0.022 + speedFactor * 0.038 + gas * 0.022 + (boost ? 0.028 : 0);
      this.evGain.gain.setTargetAtTime(evVol, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      this.lastTargets = { mode: 'ev', evSubHz: Math.round(baseEv), evHumHz: Math.round(baseEv * 1.498), evCutoffHz: Math.round(evCutoff), evVol: Number(evVol.toFixed(3)), engineCutoffHz: 0 };
    } else {
      this.evGain.gain.setTargetAtTime(0, t, 0.06);
      const baseFreq = pr.baseHz + norm * (pr.maxHz - pr.baseHz) + (boost ? 14 : 0) + gas * 6;
      let maxOscHz = 0;
      for (const item of this.engineOscs) {
        const hz = baseFreq * item.ratio;
        maxOscHz = Math.max(maxOscHz, hz);
        item.osc.frequency.setTargetAtTime(hz, t, 0.055);
      }
      const cutoff = Math.min(920, pr.cutoffBase + norm * pr.cutoffSpan + gas * 140 + (boost ? 180 : 0));
      this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.07);
      this.engineGain.gain.setTargetAtTime(0.18 + gas * 0.085 + (boost ? 0.055 : 0), t, 0.07);
      this.lastTargets = { mode: pr.kind, baseFreqHz: Math.round(baseFreq), maxOscHz: Math.round(maxOscHz), engineCutoffHz: Math.round(cutoff), evVol: 0 };

      const targetBoost = pr.turbo > 0 && gas > 0.5 && norm > 0.52 ? Math.min(1, (norm - 0.38) * 1.2 + (boost ? 0.4 : 0)) : 0;
      this.boostPressure += (targetBoost - this.boostPressure) * Math.min(1, dt * (targetBoost > this.boostPressure ? 2.2 : 4.2));

      if (pr.bovStrength > 0 && this.lastGas > 0.5 && gas < 0.2 && this.boostPressure > 0.42 && speed > 60) {
        this.triggerBov(this.boostPressure * pr.bovStrength);
        this.boostPressure *= 0.25;
      }
      if (pr.bovStrength > 0 && gear > this.lastGear && speed > 36) {
        this.triggerBov(Math.max(0.4, this.boostPressure) * pr.bovStrength * 0.8);
        if (boost) this.triggerBackfire(0.5);
        this.boostPressure *= 0.35;
      }
    }

    // 胎啸、滚胎噪与风噪（EV 车胎噪与风噪略突出，燃油车平衡融合）
    const evMix = pr.kind === 'ev' ? 1.45 : 1.0;
    const slideIntensity = Math.min(1, Math.max(0, (drift - 7.5) / 28));
    this.tireFilterA.frequency.setTargetAtTime(520 + slideIntensity * 140, t, 0.08);
    this.tireFilterB.frequency.setTargetAtTime(920 + slideIntensity * 210, t, 0.08);
    this.tireGain.gain.setTargetAtTime(slideIntensity * 0.115 * (pr.kind === 'ev' ? 1.15 : 1.0), t, 0.08);

    this.rollFilter.frequency.setTargetAtTime(190 + speedFactor * 240, t, 0.09);
    this.rollGain.gain.setTargetAtTime((0.02 + speedFactor * 0.11) * evMix, t, 0.09);

    this.sprayGain.gain.setTargetAtTime((speedFactor * 0.048 + slideIntensity * 0.095) * evMix, t, 0.09);
    this.windFilter.frequency.setTargetAtTime(340 + speedFactor * 520, t, 0.1);
    this.windGain.gain.setTargetAtTime((0.02 + speedFactor * 0.115) * evMix, t, 0.1);

    this.nitroFilter.frequency.setTargetAtTime(boost ? 420 : 280, t, 0.08);
    this.nitroGain.gain.setTargetAtTime(boost ? (pr.kind === 'ev' ? 0.14 : 0.22) : 0, t, 0.08);

    this.scrapeCooldown = Math.max(0, this.scrapeCooldown - dt);
    this.lastGear = gear;
    this.lastGas = gas;
  }

  playCountdownTick(isFinalThree = false) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFinalThree ? 660 : 520, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  /** 柔和暖调涡轮泄压阀（彻底去掉高频嘶叫，改为沉稳气动呼气声） */
  triggerBov(strength = 0.6) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.2, Math.min(0.85, strength));
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980 + s * 320, t);
    filter.frequency.exponentialRampToValueAtTime(420, t + 0.32);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    [0, 0.08, 0.155].forEach((offset, idx) => {
      const peak = 0.16 * s * Math.pow(0.66, idx);
      gain.gain.linearRampToValueAtTime(peak, t + offset + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.008, t + offset + 0.068);
    });
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.36);
  }

  /** 低沉排气管回火闷响 */
  triggerBackfire(strength = 0.5) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.2, Math.min(0.85, strength));
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105 + s * 22, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.13);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.2 * s, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(oscGain).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.16);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(lp).connect(ng).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.13);
  }

  updateGutter(intensity, speed = 0) {
    if (!this.ctx || !this.gutterGain) return;
    this.gutterGain.gain.setTargetAtTime(intensity * Math.min(1, speed / 95) * 0.24, this.ctx.currentTime, 0.06);
  }

  playScrape(intensity = 0.45) {
    if (!this.ctx || !this.noiseBuffer || this.scrapeCooldown > 0) return;
    this.scrapeCooldown = 0.16;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(860 + Math.random() * 280, t);
    bp.Q.value = 1.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(Math.min(0.16, 0.07 + intensity * 0.09), t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp).connect(gain).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.2);
  }

  playImpact(intensity = 0.75) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.25, Math.min(1.0, intensity));
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.38 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.28);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(lp).connect(ng).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.22);
  }

  playPuddleSplash(intensity = 0.65) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.2, Math.min(0.9, intensity));
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, t);
    bp.frequency.exponentialRampToValueAtTime(720, t + 0.22);
    bp.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.18 * s, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    src.connect(bp).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + 0.27);
  }

  playLightFlash(turningOn = true) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(turningOn ? 580 : 320, t);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 260 : 160, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  /** 温暖低频涡轮出弯推背音（无刺耳锯齿高频） */
  playTurboSurge(tier = 1) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + tier * 24, t);
    osc.frequency.exponentialRampToValueAtTime(250 + tier * 65, t + 0.3);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 540;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.15 + tier * 0.03, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(lp).connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.45);
    if (this.profile.kind !== 'ev') {
      this.triggerBackfire(0.42 + tier * 0.1);
    }
  }

  /** 清脆克制的奖励提示音（贴弯心 Apex / 加速带 / 超车） */
  playRewardChime(kind = 'apex') {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes =
      kind === 'overtake' ? [523.25, 659.25, 783.99]
      : kind === 'pad' ? [392, 587.33]
      : [493.88, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.04);
      g.gain.linearRampToValueAtTime(0.11, t + i * 0.04 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.04 + 0.22);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.04);
      osc.stop(t + i * 0.04 + 0.24);
    });
  }

  playLapChime(isBest = false, isFinal = false) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = isFinal
      ? [440, 554.37, 659.25, 880]
      : isBest
        ? [523.25, 659.25, 783.99]
        : [440, 587.33];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.055);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.055);
      g.gain.linearRampToValueAtTime(0.14, t + i * 0.055 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.28);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.3);
    });
  }

  /** 跑图突发事件与改装升级音效（全部走暖声低通主总线，绝不刺耳破音） */
  playEventSfx(kind = 'dodge') {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    if (kind === 'thunder' || kind === 'zap') {
      // 深沉雨夜闷雷 + 柔和电弧震荡（绝无尖锐高频破音）
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(kind === 'zap' ? 760 : 420, t);
        lp.frequency.exponentialRampToValueAtTime(110, t + 1.15);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.001, t);
        ng.gain.linearRampToValueAtTime(kind === 'zap' ? 0.42 : 0.34, t + 0.04);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
        src.connect(lp).connect(ng).connect(this.master);
        src.start(t);
        src.stop(t + 1.3);
      }
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(kind === 'zap' ? 115 : 74, t);
      sub.frequency.exponentialRampToValueAtTime(28, t + 0.65);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(kind === 'zap' ? 0.36 : 0.28, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      sub.connect(sg).connect(this.master);
      sub.start(t);
      sub.stop(t + 0.72);
      return;
    }

    if (kind === 'thanosHit') {
      // 灭霸稳如泰山厚重低频闷响
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, t);
      osc.frequency.exponentialRampToValueAtTime(32, t + 0.32);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.38);
      return;
    }

    if (kind === 'penguinHit') {
      // 凑企鹅俏皮弹飞双音滑音
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(860, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.28);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.32);
      return;
    }

    // dodge / upgrade：清脆温暖三和弦提示音
    const notes = kind === 'upgrade' ? [523.25, 659.25, 783.99, 1046.5] : [493.88, 659.25, 987.77];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.04);
      g.gain.linearRampToValueAtTime(0.11, t + i * 0.04 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.04 + 0.2);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.04);
      osc.stop(t + i * 0.04 + 0.22);
    });
  }

  /** 氮气点火瞬间的推背冲击声（温暖厚实涡轮增压吸气感） */
  playNitroIgnite() {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.18);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 580;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(lp).connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.3);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(280, t);
      bp.frequency.exponentialRampToValueAtTime(680, t + 0.18);
      bp.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, t);
      ng.gain.linearRampToValueAtTime(0.22, t + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      src.connect(bp).connect(ng).connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.28);
    }
  }

  /** 氮气耗尽断气泄压 + 空槽提醒（避免干按没反馈！） */
  playNitroEmpty(isRetryClick = false) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    if (isRetryClick) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.1);
      return;
    }

    // 断气泄压嘶声（620 -> 180Hz 温和下坠）
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, t);
      bp.frequency.exponentialRampToValueAtTime(180, t + 0.36);
      bp.Q.value = 1.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, t);
      ng.gain.linearRampToValueAtTime(0.22, t + 0.025);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      src.connect(bp).connect(ng).connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.4);
    }
    // 温和低沉双短提示音：330 -> 220Hz
    [330, 220].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t + i * 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.09 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.14);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.16);
    });
  }

  suspend() {
    this.pauseBgm();
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => this._attachBgmToContext()).catch(() => {});
    } else if (this.ctx && this.ctx.state === 'running') {
      this._attachBgmToContext();
    }
    if (this.bgmEl && this.bgmEnabled && !this.muted) {
      this.bgmEl.volume = this.bgmSource ? 1 : this._targetBgmLevel();
      this.bgmEl.play().then(() => {
        this.bgmNeedsUnlock = false;
        this._notifyBgmChange();
      }).catch(() => {});
    }
  }
}
