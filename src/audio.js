export class AudioEngine {
  constructor(){this.ctx=null;this.muted=false;this.master=null;this.noise=null;this.engine=[];this.rainGain=null;this.tireGain=null;this.lastGear=1;}
  start(){
    if(this.ctx){this.ctx.resume();return;}
    const ctx=this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    this.master=ctx.createGain();this.master.gain.value=this.muted?0:.22;this.master.connect(ctx.destination);
    const low=ctx.createBiquadFilter();low.type='lowpass';low.frequency.value=560;low.Q.value=.7;low.connect(this.master);
    for(const [type,amount] of [['sawtooth',.26],['triangle',.18],['sine',.16]]){
      const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=type;gain.gain.value=amount;osc.frequency.value=65;osc.connect(gain).connect(low);osc.start();this.engine.push(osc);
    }
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let seed=9217;for(let i=0;i<data.length;i++){seed=(1664525*seed+1013904223)>>>0;data[i]=(seed/2147483648-1)*.5;}
    const source=this.noise=ctx.createBufferSource();source.buffer=buffer;source.loop=true;
    const rainFilter=ctx.createBiquadFilter();rainFilter.type='lowpass';rainFilter.frequency.value=1800;
    this.rainGain=ctx.createGain();this.rainGain.gain.value=.09;source.connect(rainFilter).connect(this.rainGain).connect(this.master);
    const tireFilter=ctx.createBiquadFilter();tireFilter.type='bandpass';tireFilter.frequency.value=1800;tireFilter.Q.value=.7;
    this.tireGain=ctx.createGain();this.tireGain.gain.value=0;source.connect(tireFilter).connect(this.tireGain).connect(this.master);source.start();
  }
  setMuted(muted){this.muted=muted;if(this.master)this.master.gain.setTargetAtTime(muted?0:.22,this.ctx.currentTime,.06);}
  update(speed,gas,drift,gear,boost){if(!this.ctx)return;const t=this.ctx.currentTime;const rpm=75+Math.min(speed,220)*.52+gas*24+(boost?30:0);this.engine.forEach((o,i)=>o.frequency.setTargetAtTime(rpm*[1,2.02,.51][i],t,.055));this.tireGain.gain.setTargetAtTime(Math.min(.19,Math.max(0,drift-5)*.009),t,.06);if(gear>this.lastGear&&speed>22)this.shift();this.lastGear=gear;}
  shift(){if(!this.ctx)return;const ctx=this.ctx,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=this.noise.buffer;filter.type='highpass';filter.frequency.value=900;const t=ctx.currentTime;gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.42,t+.025);gain.gain.exponentialRampToValueAtTime(.001,t+.29);source.connect(filter).connect(gain).connect(this.master);source.start(t);source.stop(t+.3);}
  suspend(){this.ctx?.suspend();}
  resume(){this.ctx?.resume();}
}
