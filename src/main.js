import * as THREE from 'three';
import './style.css';
import { createWorld,createCar,createRain,createEffects,roadAt,roadPos,TRACK_LENGTH,ROAD_HALF } from './world.js';
import { AudioEngine } from './audio.js';

const $=id=>document.getElementById(id);
const scene=new THREE.Scene();const camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.1,230);
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,.6));renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
$('game').appendChild(renderer.domElement);
const world=createWorld(scene),car=createCar(scene),rain=createRain(scene,camera),effects=createEffects(scene),audio=new AudioEngine();
const keys=new Set(),touch=new Set();let mode='sprint',state='menu',last=performance.now(),elapsed=0,remaining=60;
let s=30,offset=0,speed=66,yaw=roadAt(s).heading,lateral=0,steering=0,boostEnergy=1;
let score=0,bestCombo=0,combo=0,multiplier=1,comboHold=0,collisionCooldown=0,flameTime=0,shake=0,lastNotice=0;
const tmp=new THREE.Vector3(),desiredCamera=new THREE.Vector3(),lookTarget=new THREE.Vector3();
const canvas=$('minimap'),ctx=canvas.getContext('2d');
const maxSpeed=207;const tailHistory=[];let trailClock=0;
function reset(){tailHistory.length=0;trailClock=0;s=30;offset=0;speed=66;yaw=roadAt(s).heading;lateral=0;steering=0;boostEnergy=1;score=0;bestCombo=0;combo=0;multiplier=1;comboHold=0;collisionCooldown=0;flameTime=0;shake=0;elapsed=0;remaining=60;audio.lastGear=1;updateHUD();}
function start(){reset();state='playing';$('menu').classList.add('hidden');$('result').classList.add('hidden');$('pauseScreen').classList.add('hidden');$('hud').classList.remove('hidden');$('touch').classList.toggle('hidden',!isTouch());$('modeLabel').textContent=mode==='sprint'?'60 SEC SPRINT':'FULL DOWNHILL';audio.start();last=performance.now();}
function isTouch(){return matchMedia('(pointer:coarse)').matches||innerWidth<750;}
function finish(){if(state!=='playing')return;bankCombo();state='result';$('hud').classList.add('hidden');$('touch').classList.add('hidden');$('result').classList.remove('hidden');audio.suspend();let grade=score>14000?'S':score>7500?'A':score>3500?'B':score>1200?'C':'D';$('resultGrade').textContent=grade;$('resultTitle').textContent=grade==='S'?'秋名山之魂':grade==='A'?'雨夜传说':grade==='B'?'追逐尾灯':'下一趟，更快。';$('resultSub').textContent=mode==='downhill'&&s>=TRACK_LENGTH-25?'终点已到。山路记住了你的名字。':'每一道弯，都是你留下的签名。';$('finalScore').textContent=Math.round(score).toLocaleString();$('finalCombo').textContent=Math.round(bestCombo).toLocaleString();$('finalTime').textContent=`${Math.floor(elapsed/60)}:${String(Math.floor(elapsed%60)).padStart(2,'0')}.${String(Math.floor(elapsed%1*10))}`;}
function pause(){if(state==='playing'){state='paused';$('pauseScreen').classList.remove('hidden');$('touch').classList.add('hidden');audio.suspend();}else if(state==='paused'){state='playing';$('pauseScreen').classList.add('hidden');$('touch').classList.toggle('hidden',!isTouch());audio.resume();last=performance.now();}}
function bankCombo(){if(combo>0){score+=combo;bestCombo=Math.max(bestCombo,combo);combo=0;multiplier=1;}}
function notify(text){$('toast').textContent=text;$('toast').classList.add('show');lastNotice=performance.now();}
function pressed(...names){return names.some(name=>keys.has(name)||touch.has(name));}
function updatePhysics(dt){
  remaining=mode==='sprint'?Math.max(0,60-elapsed):Math.max(0,TRACK_LENGTH-s);
  const gas=pressed('KeyW','ArrowUp','gas')?1:0,brake=pressed('KeyS','ArrowDown')?1:0;
  const handbrake=pressed('Space','brake'),boost=pressed('ShiftLeft','ShiftRight','boost')&&boostEnergy>.04;
  const input=(pressed('KeyD','ArrowRight','right')?1:0)-(pressed('KeyA','ArrowLeft','left')?1:0);
  steering=THREE.MathUtils.damp(steering,input,7,dt);
  const accel=gas?18.5:1.8;
  speed+=((accel+(boost?27:0))-(speed*.09+speed*speed*.00034)-(brake?49:0)-(handbrake?13:0))*dt;
  speed=THREE.MathUtils.clamp(speed,0,maxSpeed);
  boostEnergy=THREE.MathUtils.clamp(boostEnergy+(boost?-.17:.045)*dt,0,1);
  const road=roadAt(s);
  let difference=THREE.MathUtils.euclideanModulo(yaw-road.heading+Math.PI,Math.PI*2)-Math.PI;
  // Guided alignment holds the car in a controllable slide, without auto-steering away the player's input.
  const turnForce=steering*(.7+speed*.0085)*(handbrake?1.43:1);
  const alignment=(handbrake?1.20:2.25);
  yaw+=(-turnForce-difference*alignment)*dt;
  difference=THREE.MathUtils.euclideanModulo(yaw-road.heading+Math.PI,Math.PI*2)-Math.PI;
  const targetLateral=-Math.sin(difference)*speed/3.6*(handbrake?1.38:1);
  lateral=THREE.MathUtils.damp(lateral,targetLateral,handbrake?2.8:4.7,dt);
  s+=Math.max(0,speed/3.6*Math.cos(difference))*dt;
  offset+=lateral*dt;
  collisionCooldown=Math.max(0,collisionCooldown-dt);
  if(Math.abs(offset)>ROAD_HALF-.75){
    offset=Math.sign(offset)*(ROAD_HALF-.75);
    lateral=-lateral*.24;yaw+=Math.sign(offset)*.13;speed*=collisionCooldown>0?.99:.73;
    if(collisionCooldown<=0){effects.spark(roadPos(s,Math.sign(offset)*5.8,.5));shake=.24;collisionCooldown=.7;notify('GUARDRAIL  //  撞击减速');bankCombo();}
  }
  const angle=Math.abs(Math.atan2(lateral,Math.max(3,speed/3.6)))*180/Math.PI;
  const drifting=angle>7.2&&speed>43&&(Math.abs(steering)>.15||handbrake);
  if(drifting){
    const near=Math.abs(offset)>3.8;
    multiplier=Math.min(5,multiplier+dt*(near?.65:.31));
    combo+=dt*(17+angle*4.8)*(near?1.9:1)*multiplier;
    comboHold=1.8;
    if(near&&Math.random()<dt*11){effects.spark(roadPos(s,Math.sign(offset)*6.05,.18));shake=Math.max(shake,.035);}
    if(Math.random()<dt*13)effects.smoke(roadPos(s,offset+Math.sign(steering)*.75,.07));
    if(near&&lastNotice<performance.now()-2800)notify('GUTTER RUN  //  弯心加成');
  }else if(comboHold>0){comboHold-=dt;}else bankCombo();
  const gear=speed<35?1:speed<65?2:speed<100?3:speed<145?4:5;
  if(boost||(!gas&&speed>65&&flameTime<.05))flameTime=Math.max(flameTime,boost?.12:.02);
  audio.update(speed,gas,drifting?angle:0,gear,boost);
  flameTime=Math.max(0,flameTime-dt);
  car.flame.visible=flameTime>0&&speed>45;
  car.flame.scale.setScalar(.7+(boost?Math.random()*.7:Math.random()*.3));
  const p=roadAt(s);car.root.position.set(p.x+p.rightX*offset,p.y+.035,p.z+p.rightZ*offset);car.root.rotation.y=yaw;
  car.shell.rotation.z=THREE.MathUtils.damp(car.shell.rotation.z,-steering*.065-lateral*.013,5,dt);
  car.shell.rotation.x=THREE.MathUtils.damp(car.shell.rotation.x,(brake?-.042:gas?.024:0),4,dt);
  for(const wheel of car.wheels){wheel.tire.rotation.x+=speed*dt*.015;wheel.rim.rotation.x+=speed*dt*.015;if(wheel.z<0)wheel.pivot.rotation.y=-steering*.3;}
  trailClock+=dt;if(trailClock>.045){trailClock=0;tailHistory.unshift({x:car.root.position.x,y:car.root.position.y+.87,z:car.root.position.z,heading:yaw});if(tailHistory.length>10)tailHistory.pop();}
  const trail=car.trailPositions;
  for(let side=0;side<2;side++)for(let i=0;i<9;i++){
    const a=tailHistory[Math.min(i,tailHistory.length-1)],b=tailHistory[Math.min(i+1,tailHistory.length-1)];
    for(const [j,point] of [[0,a],[1,b]]){const n=(side*9+i)*6+j*3;if(point){const shift=side?-.72:.72;trail[n]=point.x+Math.cos(point.heading)*shift+Math.sin(point.heading)*2.27;trail[n+1]=point.y;trail[n+2]=point.z-Math.sin(point.heading)*shift+Math.cos(point.heading)*2.27;}else{trail[n]=0;trail[n+1]=-999;trail[n+2]=0;}}
  }car.trails.geometry.attributes.position.needsUpdate=true;car.trails.visible=speed>50;
  const exhaust=roadPos(s-2.1,offset,.14);if(drifting&&Math.random()<dt*13)effects.smoke(exhaust);
  if(mode==='sprint'&&elapsed>=60||mode==='downhill'&&s>=TRACK_LENGTH-25)finish();
}
function updateHUD(angle=0,gear=1,drifting=false){
  const time=mode==='sprint'?remaining:elapsed;
  $('timer').innerHTML=`${String(Math.floor(time/60)).padStart(2,'0')}:${String(Math.floor(time%60)).padStart(2,'0')}<span>.${String(Math.floor(time%1*100)).padStart(2,'0')}</span>`;
  $('progressBar').style.width=`${Math.min(100,(mode==='sprint'?elapsed/60:s/TRACK_LENGTH)*100)}%`;
  $('sector').textContent=`SECTOR ${String(Math.min(4,Math.floor(s/(TRACK_LENGTH/4))+1)).padStart(2,'0')} / 04`;
  $('speedNum').textContent=String(Math.round(speed)).padStart(3,'0');$('gear').textContent=gear;
  $('tachFill').style.width=`${Math.min(100,(speed%42)/42*85+15)}%`;
  $('comboPoints').textContent=String(Math.round(combo)).padStart(4,'0');$('multiplier').textContent=`×${multiplier.toFixed(1)}`;$('driftAngle').textContent=`DRIFT ANGLE ${String(Math.round(angle)).padStart(2,'0')}°`;
  $('comboBar').style.width=`${Math.max(0,comboHold/1.8)*100}%`;$('combo').classList.toggle('active',drifting||comboHold>0);
  const ahead=roadAt(s+75),here=roadAt(s+20);const turn=(ahead.heading-here.heading)*180/Math.PI;
  $('cornerName').textContent=`${String(Math.min(12,Math.floor(s/140)+1)).padStart(2,'0')} / ${Math.abs(turn)>8?(turn>0?'左发卡弯':'右发卡弯'):'连续弯道'} · ${Math.round(Math.abs(turn))}°`;
  drawMap();
}
function drawMap(){ctx.clearRect(0,0,190,116);const center=roadAt(s),angle=-center.heading;const points=[];
  for(let d=-24;d<=135;d+=4){const p=roadAt(Math.max(0,Math.min(TRACK_LENGTH,s+d)));const dx=p.x-center.x,dz=p.z-center.z;const rx=dx*Math.cos(angle)+dz*Math.sin(angle);points.push([95+rx*.76,102-d*.7]);}
  ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='rgba(110,145,157,.38)';ctx.lineWidth=13;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.strokeStyle='#c8d9dc';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#ff8367';ctx.beginPath();ctx.arc(95+offset*.76,85,5,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(238,246,248,.45)';ctx.font='10px Barlow Condensed';ctx.fillText('↓ YOU',109,89);
}
function updateCamera(dt,t){const p=car.root.position,angle=yaw;
  const mobile=innerWidth<700;const follow=mobile?15:10.5;
  desiredCamera.set(p.x+Math.sin(angle)*follow,p.y+(mobile?5.3:4.4),p.z+Math.cos(angle)*follow);
  camera.position.lerp(desiredCamera,1-Math.exp(-4.3*dt));
  lookTarget.set(p.x-Math.sin(angle)*(mobile?8:14),p.y+1.35,p.z-Math.cos(angle)*(mobile?8:14));
  if(shake>0){camera.position.x+=(Math.sin(t*91)*shake*.12);camera.position.y+=Math.cos(t*107)*shake*.07;shake=Math.max(0,shake-dt);}
  camera.lookAt(lookTarget);camera.fov=THREE.MathUtils.damp(camera.fov,(mobile?86:72)+Math.max(0,speed-105)*.07,2,dt);camera.updateProjectionMatrix();}
function frame(now){requestAnimationFrame(frame);const realDt=Math.min((now-last)/1000,2),dt=Math.min(realDt,.05);last=now;const t=now/1000;
  if(state==='playing'){elapsed+=realDt;const steps=Math.max(1,Math.ceil(realDt/.05));for(let i=0;i<steps&&state==='playing';i++)updatePhysics(realDt/steps);if(state==='playing')updateHUD(Math.abs(Math.atan2(lateral,Math.max(3,speed/3.6)))*180/Math.PI,speed<35?1:speed<65?2:speed<100?3:speed<145?4:5,comboHold>0);}
  else if(state==='menu'){const p=roadAt(s);car.root.position.set(p.x,p.y+.035,p.z);car.root.rotation.y=p.heading;car.shell.rotation.z=Math.sin(t*.8)*.008;}
  updateCamera(dt,t);world.updateLights(s);rain.update(dt);effects.update(dt);
  if(lastNotice&&now-lastNotice>1450)$('toast').classList.remove('show');
  renderer.render(scene,camera);
}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,.6));if(state==='playing')$('touch').classList.toggle('hidden',!isTouch());}
window.addEventListener('resize',resize);
window.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.code==='Escape'||e.code==='KeyP')pause();if(e.code==='Enter'&&state==='menu')start();if(e.code==='Enter'&&state==='result')start();});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();touch.clear();if(state==='playing')pause();});
for(const btn of document.querySelectorAll('[data-control]')){
  const control=btn.dataset.control;
  btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);touch.add(control);btn.classList.add('pressed');});
  const release=()=>{touch.delete(control);btn.classList.remove('pressed');};btn.addEventListener('pointerup',release);btn.addEventListener('pointercancel',release);btn.addEventListener('lostpointercapture',release);
}
for(const btn of document.querySelectorAll('.mode'))btn.addEventListener('click',()=>{mode=btn.dataset.mode;document.querySelectorAll('.mode').forEach(m=>m.classList.toggle('selected',m===btn));});
$('start').onclick=start;$('restart').onclick=start;$('backMenu').onclick=()=>{state='menu';$('result').classList.add('hidden');$('menu').classList.remove('hidden');$('hud').classList.add('hidden');s=30;};$('pause').onclick=pause;$('resume').onclick=pause;
$('mute').onclick=()=>{audio.setMuted(!audio.muted);$('mute').textContent=audio.muted?'♫ OFF':'♫ ON';};
window.__AKINA__={get state(){return {mode,state,s,speed,score,combo,remaining,elapsed,offset};}};
reset();requestAnimationFrame(frame);
