/** 纯程序化 Web Audio 引擎：调平谐波引擎 + 涡轮泄压阀 + 双共振峰胎啸 + 隧道混响 + 倒计时提示 + 连击低音律动 */
function makeDriveCurve(amount = 2.1) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

function makePinkNoiseBuffer(ctx, seconds = 3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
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
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11));
    b6 = white * 0.115926;
  }
  return buffer;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.sfxBus = null;
    this.tunnelWetGain = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.engineOscs = [];
    this.engineFilter = null;
    this.engineGain = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.rainGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.tireFilterA = null;
    this.tireFilterB = null;
    this.tireGain = null;
    this.sprayGain = null;
    this.gutterGain = null;
    this.nitroGain = null;
    this.pulseOsc = null;
    this.pulseGain = null;
    this.lastGear = 1;
    this.lastGas = 0;
    this.boostPressure = 0;
    this.scrapeCooldown = 0;
    this.lastUpdateT = 0;
    this.pulsePhase = 0;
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

    // 主总线：Master -> DynamicsCompressor -> Destination（防削波）
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;
    this.compressor.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.34;
    this.master.connect(this.compressor);

    // 车辆/胎啸/回火子总线（用于并联隧道短混响）
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1;
    this.sfxBus.connect(this.master);

    // 轻量隧道回声支路（Delay 68ms + Feedback 0.32 + Lowpass 1350Hz）
    const delay = ctx.createDelay(0.25);
    delay.delayTime.value = 0.068;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 1350;
    this.tunnelWetGain = ctx.createGain();
    this.tunnelWetGain.gain.value = 0;

    this.sfxBus.connect(delay);
    delay.connect(echoLp);
    echoLp.connect(fb);
    fb.connect(delay);
    echoLp.connect(this.tunnelWetGain);
    this.tunnelWetGain.connect(this.master);

    // 1. 多谐波柔和过载引擎（调平后更沉稳少毛刺）
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(2.1);
    shaper.oversample = '2x';

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 540;
    this.engineFilter.Q.value = 1.4;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.24;

    shaper.connect(this.engineFilter).connect(this.engineGain).connect(this.sfxBus);

    const oscSpecs = [
      ['sawtooth', 0.22, 1.0],
      ['sawtooth', 0.14, 1.007],
      ['triangle', 0.2, 2.01],
      ['sine', 0.32, 0.5],
    ];
    for (const [type, amount, ratio] of oscSpecs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = 66 * ratio;
      gain.gain.value = amount;
      osc.connect(gain).connect(shaper);
      osc.start();
      this.engineOscs.push({ osc, ratio });
    }

    // 2. 高转涡轮哨声
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1400;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    const turboHp = ctx.createBiquadFilter();
    turboHp.type = 'highpass';
    turboHp.frequency.value = 1150;
    this.turboOsc.connect(turboHp).connect(this.turboGain).connect(this.sfxBus);
    this.turboOsc.start();

    // 粉红噪声共享源
    this.noiseBuffer = makePinkNoiseBuffer(ctx, 3);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    noiseSrc.loop = true;

    // 3. 分层雨夜底噪 + 高速风噪
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1850;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.15;
    noiseSrc.connect(rainFilter).connect(this.rainGain).connect(this.master);

    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 580;
    this.windFilter.Q.value = 0.65;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.02;
    noiseSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);

    // 4. 双共振峰湿滑胎啸（收敛至不刺耳区间）
    this.tireFilterA = ctx.createBiquadFilter();
    this.tireFilterA.type = 'bandpass';
    this.tireFilterA.frequency.value = 920;
    this.tireFilterA.Q.value = 4.2;
    this.tireFilterB = ctx.createBiquadFilter();
    this.tireFilterB.type = 'bandpass';
    this.tireFilterB.frequency.value = 1950;
    this.tireFilterB.Q.value = 4.8;
    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0;
    noiseSrc.connect(this.tireFilterA).connect(this.tireGain);
    noiseSrc.connect(this.tireFilterB).connect(this.tireGain);
    this.tireGain.connect(this.sfxBus);

    // 5. 涉水水幕刷刷声
    const sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = 'highpass';
    sprayFilter.frequency.value = 2500;
    this.sprayGain = ctx.createGain();
    this.sprayGain.gain.value = 0;
    noiseSrc.connect(sprayFilter).connect(this.sprayGain).connect(this.master);

    // 6. 排水渠压沟低沉共振
    const gutterFilter = ctx.createBiquadFilter();
    gutterFilter.type = 'bandpass';
    gutterFilter.frequency.value = 190;
    gutterFilter.Q.value = 2.0;
    this.gutterGain = ctx.createGain();
    this.gutterGain.gain.value = 0;
    noiseSrc.connect(gutterFilter).connect(this.gutterGain).connect(this.sfxBus);

    // 7. 氮气推背气流层
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'lowpass';
    nitroFilter.frequency.value = 500;
    nitroFilter.Q.value = 2.2;
    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;
    noiseSrc.connect(nitroFilter).connect(this.nitroGain).connect(this.sfxBus);

    // 8. 克制的暗色低音律动（连击 ×2.2 以上按 128 BPM 浮现）
    this.pulseOsc = ctx.createOscillator();
    this.pulseOsc.type = 'triangle';
    this.pulseOsc.frequency.value = 55;
    const pulseLp = ctx.createBiquadFilter();
    pulseLp.type = 'lowpass';
    pulseLp.frequency.value = 240;
    this.pulseGain = ctx.createGain();
    this.pulseGain.gain.value = 0;
    this.pulseOsc.connect(pulseLp).connect(this.pulseGain).connect(this.master);
    this.pulseOsc.start();

    noiseSrc.start();
    this.lastUpdateT = ctx.currentTime;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.05);
    }
  }

  /** 环境声场切换：隧道混响 + 抑雨 + 高连击暗色低音脉动 */
  setEnvironment({ inTunnel = false, comboMul = 1, playing = false } = {}) {
    if (!this.ctx || !this.tunnelWetGain) return;
    const t = this.ctx.currentTime;
    this.tunnelWetGain.gain.setTargetAtTime(inTunnel ? 0.34 : 0, t, 0.14);
    this.rainGain.gain.setTargetAtTime(inTunnel ? 0.035 : 0.15, t, 0.16);

    if (playing && comboMul >= 2.2) {
      const bpm = 128;
      this.pulsePhase = (t * (bpm / 60)) % 1;
      const env = Math.pow(Math.max(0, 1 - this.pulsePhase * 2.2), 2);
      const level = Math.min(0.11, 0.06 + (comboMul - 2.2) * 0.015) * env;
      const note = Math.floor(t * (bpm / 60) * 0.25) % 2 === 0 ? 55 : 49;
      this.pulseOsc.frequency.setTargetAtTime(note, t, 0.02);
      this.pulseGain.gain.setTargetAtTime(level, t, 0.03);
    } else {
      this.pulseGain.gain.setTargetAtTime(0, t, 0.12);
    }
  }

  update(speed, gas, drift, gear, boost, rpmNorm = null) {
    if (!this.ctx || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.001, t - this.lastUpdateT));
    this.lastUpdateT = t;

    const norm = rpmNorm !== null ? rpmNorm : Math.min(1, ((speed % 42) / 42) * 0.85 + 0.15);
    const baseFreq = 56 + norm * 140 + (boost ? 22 : 0) + gas * 9;
    for (const item of this.engineOscs) {
      item.osc.frequency.setTargetAtTime(baseFreq * item.ratio, t, 0.045);
    }
    const cutoff = 300 + norm * 1250 + gas * 420 + (boost ? 650 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.19 + gas * 0.095 + (boost ? 0.065 : 0), t, 0.06);

    const targetBoost = gas > 0.5 && norm > 0.48 ? Math.min(1, (norm - 0.35) * 1.3 + (boost ? 0.45 : 0)) : 0;
    this.boostPressure += (targetBoost - this.boostPressure) * Math.min(1, dt * (targetBoost > this.boostPressure ? 2.4 : 4.5));
    this.turboOsc.frequency.setTargetAtTime(1450 + this.boostPressure * 1800 + (boost ? 340 : 0), t, 0.06);
    this.turboGain.gain.setTargetAtTime(this.boostPressure * (0.015 + (boost ? 0.014 : 0)), t, 0.06);

    if (this.lastGas > 0.5 && gas < 0.2 && this.boostPressure > 0.38 && speed > 55) {
      this.triggerBov(this.boostPressure);
      if (this.boostPressure > 0.62) this.triggerBackfire(0.6);
      this.boostPressure *= 0.25;
    }

    if (gear > this.lastGear && speed > 28) {
      this.triggerBov(Math.max(0.48, this.boostPressure));
      this.triggerBackfire(boost ? 0.85 : 0.42);
      this.boostPressure *= 0.35;
    }

    const slideIntensity = Math.min(1, Math.max(0, (drift - 5.5) / 26));
    const speedFactor = Math.min(1, speed / 150);
    this.tireFilterA.frequency.setTargetAtTime(900 + slideIntensity * 220, t, 0.06);
    this.tireFilterB.frequency.setTargetAtTime(1920 + slideIntensity * 420, t, 0.06);
    this.tireGain.gain.setTargetAtTime(slideIntensity * 0.17, t, 0.055);
    this.sprayGain.gain.setTargetAtTime(speedFactor * 0.042 + slideIntensity * 0.12, t, 0.07);

    this.windFilter.frequency.setTargetAtTime(420 + speedFactor * 1150, t, 0.08);
    this.windGain.gain.setTargetAtTime(0.02 + speedFactor * 0.13, t, 0.08);
    this.nitroGain.gain.setTargetAtTime(boost ? 0.3 : 0, t, 0.06);

    this.scrapeCooldown = Math.max(0, this.scrapeCooldown - dt);
    this.lastGear = gear;
    this.lastGas = gas;
  }

  /** 最后 10 秒倒计时提示滴答声 */
  playCountdownTick(isFinalThree = false) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFinalThree ? 1180 : 880, t);
    osc.frequency.exponentialRampToValueAtTime(isFinalThree ? 740 : 620, t + 0.08);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(isFinalThree ? 0.24 : 0.14, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  triggerBov(strength = 0.7) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.25, Math.min(1, strength));
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2500 + s * 800, t);
    filter.frequency.exponentialRampToValueAtTime(1120, t + 0.34);
    filter.Q.value = 3.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    const pulses = [0, 0.075, 0.145, 0.21];
    pulses.forEach((offset, idx) => {
      const peak = 0.28 * s * Math.pow(0.68, idx);
      gain.gain.linearRampToValueAtTime(peak, t + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.008, t + offset + 0.062);
    });
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.4);
  }

  triggerBackfire(strength = 0.6) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.2, Math.min(1, strength));

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 + s * 32, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.12);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.22 * s, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(oscGain).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.15);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 460;
    bp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(bp).connect(ng).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.12);
  }

  updateGutter(intensity, speed = 0) {
    if (!this.ctx || !this.gutterGain) return;
    const level = intensity * Math.min(1, speed / 90) * 0.32;
    this.gutterGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  playScrape(intensity = 0.5) {
    if (!this.ctx || !this.noiseBuffer || this.scrapeCooldown > 0) return;
    this.scrapeCooldown = 0.12;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200 + Math.random() * 800, t);
    hp.Q.value = 3.6;

    const gain = ctx.createGain();
    const peak = Math.min(0.28, 0.12 + intensity * 0.16);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    src.connect(hp).connect(gain).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.2);
  }

  playImpact(intensity = 0.85) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.3, Math.min(1.2, intensity));

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(112, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.22);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 250;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc.connect(lp).connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.3);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1350;
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.4 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    src.connect(bp).connect(ng).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.26);
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
}
