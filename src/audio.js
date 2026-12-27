/** 纯程序化 Web Audio 引擎：引擎谐波 + 涡轮泄压阀(BOV) + 双共振峰湿滑胎啸 + 分层雨夜风噪 + 护栏/排水渠反馈 */
function makeDriveCurve(amount = 3.2) {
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
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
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
    this.lastGear = 1;
    this.lastGas = 0;
    this.boostPressure = 0;
    this.scrapeCooldown = 0;
    this.lastUpdateT = 0;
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

    // 主总线：MasterGain -> DynamicsCompressor -> Destination（防止叠音爆音削波）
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

    // 1. 多谐波引擎 + 柔和饱和过载 + 动态低通
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(2.6);
    shaper.oversample = '2x';

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 620;
    this.engineFilter.Q.value = 1.6;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.24;

    shaper.connect(this.engineFilter).connect(this.engineGain).connect(this.master);

    const oscSpecs = [
      ['sawtooth', 0.24, 1.0],
      ['sawtooth', 0.16, 1.008],
      ['triangle', 0.22, 2.01],
      ['sine', 0.28, 0.5],
    ];
    for (const [type, amount, ratio] of oscSpecs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = 68 * ratio;
      gain.gain.value = amount;
      osc.connect(gain).connect(shaper);
      osc.start();
      this.engineOscs.push({ osc, ratio });
    }

    // 2. 高转涡轮增压哨声
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1400;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    const turboHp = ctx.createBiquadFilter();
    turboHp.type = 'highpass';
    turboHp.frequency.value = 1100;
    this.turboOsc.connect(turboHp).connect(this.turboGain).connect(this.master);
    this.turboOsc.start();

    // 粉红噪声共享源
    this.noiseBuffer = makePinkNoiseBuffer(ctx, 3);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    noiseSrc.loop = true;

    // 3. 分层雨夜底噪 + 高速风噪
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1900;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.16;
    noiseSrc.connect(rainFilter).connect(this.rainGain).connect(this.master);

    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600;
    this.windFilter.Q.value = 0.65;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.02;
    noiseSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);

    // 4. 双共振峰湿滑胎啸（不刺耳但有撕裂感）
    this.tireFilterA = ctx.createBiquadFilter();
    this.tireFilterA.type = 'bandpass';
    this.tireFilterA.frequency.value = 1050;
    this.tireFilterA.Q.value = 5.5;
    this.tireFilterB = ctx.createBiquadFilter();
    this.tireFilterB.type = 'bandpass';
    this.tireFilterB.frequency.value = 2250;
    this.tireFilterB.Q.value = 6.2;
    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0;
    noiseSrc.connect(this.tireFilterA).connect(this.tireGain);
    noiseSrc.connect(this.tireFilterB).connect(this.tireGain);
    this.tireGain.connect(this.master);

    // 5. 涉水水幕刷刷声（高频湿滑感）
    const sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = 'highpass';
    sprayFilter.frequency.value = 2600;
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
    noiseSrc.connect(gutterFilter).connect(this.gutterGain).connect(this.master);

    // 7. 氮气推背气流层
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'lowpass';
    nitroFilter.frequency.value = 520;
    nitroFilter.Q.value = 2.4;
    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;
    noiseSrc.connect(nitroFilter).connect(this.nitroGain).connect(this.master);

    noiseSrc.start();
    this.lastUpdateT = ctx.currentTime;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.05);
    }
  }

  update(speed, gas, drift, gear, boost, rpmNorm = null) {
    if (!this.ctx || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.001, t - this.lastUpdateT));
    this.lastUpdateT = t;

    const norm = rpmNorm !== null ? rpmNorm : Math.min(1, ((speed % 42) / 42) * 0.85 + 0.15);
    const baseFreq = 58 + norm * 145 + (boost ? 24 : 0) + gas * 10;
    for (const item of this.engineOscs) {
      item.osc.frequency.setTargetAtTime(baseFreq * item.ratio, t, 0.045);
    }
    const cutoff = 340 + norm * 1650 + gas * 580 + (boost ? 900 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.19 + gas * 0.1 + (boost ? 0.07 : 0), t, 0.06);

    // 涡轮增压压力累积与哨声
    const targetBoost = gas > 0.5 && norm > 0.48 ? Math.min(1, (norm - 0.35) * 1.3 + (boost ? 0.45 : 0)) : 0;
    this.boostPressure += (targetBoost - this.boostPressure) * Math.min(1, dt * (targetBoost > this.boostPressure ? 2.4 : 4.5));
    this.turboOsc.frequency.setTargetAtTime(1450 + this.boostPressure * 1850 + (boost ? 380 : 0), t, 0.06);
    this.turboGain.gain.setTargetAtTime(this.boostPressure * (0.018 + (boost ? 0.016 : 0)), t, 0.06);

    // 松油高增压 -> 泄压阀 flutter + 概率轻微回火
    if (this.lastGas > 0.5 && gas < 0.2 && this.boostPressure > 0.38 && speed > 55) {
      this.triggerBov(this.boostPressure);
      if (this.boostPressure > 0.62) this.triggerBackfire(0.65);
      this.boostPressure *= 0.25;
    }

    // 升档 -> 泄压阀 + 轻微排气回火
    if (gear > this.lastGear && speed > 28) {
      this.triggerBov(Math.max(0.5, this.boostPressure));
      this.triggerBackfire(boost ? 0.9 : 0.45);
      this.boostPressure *= 0.35;
    }

    // 双共振峰胎啸 & 涉水水幕
    const slideIntensity = Math.min(1, Math.max(0, (drift - 5.5) / 26));
    const speedFactor = Math.min(1, speed / 150);
    this.tireFilterA.frequency.setTargetAtTime(980 + slideIntensity * 260, t, 0.06);
    this.tireFilterB.frequency.setTargetAtTime(2080 + slideIntensity * 520, t, 0.06);
    this.tireGain.gain.setTargetAtTime(slideIntensity * 0.24, t, 0.055);
    this.sprayGain.gain.setTargetAtTime(speedFactor * 0.045 + slideIntensity * 0.14, t, 0.07);

    // 风噪与氮气
    this.windFilter.frequency.setTargetAtTime(420 + speedFactor * 1200, t, 0.08);
    this.windGain.gain.setTargetAtTime(0.02 + speedFactor * 0.14, t, 0.08);
    this.nitroGain.gain.setTargetAtTime(boost ? 0.32 : 0, t, 0.06);

    this.scrapeCooldown = Math.max(0, this.scrapeCooldown - dt);
    this.lastGear = gear;
    this.lastGas = gas;
  }

  /** 涡轮泄压阀 BOV（多脉冲 stu-tu-tu + 尾段 pshhh） */
  triggerBov(strength = 0.7) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.25, Math.min(1, strength));
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600 + s * 900, t);
    filter.frequency.exponentialRampToValueAtTime(1150, t + 0.34);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    // stu-tu-tu 脉冲包络
    const pulses = [0, 0.075, 0.145, 0.21];
    pulses.forEach((offset, idx) => {
      const peak = (0.34 * s) * Math.pow(0.68, idx);
      gain.gain.linearRampToValueAtTime(peak, t + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.008, t + offset + 0.062);
    });
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + 0.4);
  }

  /** 排气回火放炮声 */
  triggerBackfire(strength = 0.6) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.2, Math.min(1, strength));

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(130 + s * 35, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.12);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.24 * s, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(oscGain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.15);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480;
    bp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(bp).connect(ng).connect(this.master);
    src.start(t);
    src.stop(t + 0.12);
  }

  /** 排水渠压沟反馈声 */
  updateGutter(intensity, speed = 0) {
    if (!this.ctx || !this.gutterGain) return;
    const level = intensity * Math.min(1, speed / 90) * 0.34;
    this.gutterGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  /** 轻擦护栏金属刮擦声 */
  playScrape(intensity = 0.5) {
    if (!this.ctx || !this.noiseBuffer || this.scrapeCooldown > 0) return;
    this.scrapeCooldown = 0.12;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400 + Math.random() * 900, t);
    hp.Q.value = 3.8;

    const gain = ctx.createGain();
    const peak = Math.min(0.32, 0.14 + intensity * 0.18);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    src.connect(hp).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + 0.2);
  }

  /** 重撞护栏低频闷响 + 金属震颤 */
  playImpact(intensity = 0.85) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.max(0.3, Math.min(1.2, intensity));

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.22);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc.connect(lp).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.45 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    src.connect(bp).connect(ng).connect(this.master);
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
