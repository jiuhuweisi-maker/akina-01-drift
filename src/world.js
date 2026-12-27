import * as THREE from 'three';

export const TRACK_LENGTH = 1650;
export const ROAD_HALF = 6.25;
const UP = new THREE.Vector3(0, 1, 0);
const asphalt = new THREE.MeshPhongMaterial({ color: 0x344854, specular: 0x658a9e, shininess: 75, side: THREE.DoubleSide });
const shoulder = new THREE.MeshBasicMaterial({ color: 0x283743, side: THREE.DoubleSide });
const rock = new THREE.MeshBasicMaterial({ color: 0x13252e });
const railMat = new THREE.MeshBasicMaterial({ color: 0x7598ae });
const stripeMat = new THREE.MeshBasicMaterial({ color: 0xd6c4a1 });
const white = new THREE.MeshBasicMaterial({ color: 0xc4d4d8 });
const edgeGlow = new THREE.MeshBasicMaterial({ color: 0x93c5d4, side: THREE.DoubleSide });
const orange = new THREE.MeshBasicMaterial({ color: 0xffaa68 });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x17242e, metalness: .65, roughness: .45 });
const pineA = new THREE.MeshBasicMaterial({ color: 0x122b33 });
const pineB = new THREE.MeshBasicMaterial({ color: 0x1c3940 });
const glass = new THREE.MeshStandardMaterial({ color: 0x183a4c, metalness: .64, roughness: .18, transparent: true, opacity: .86 });
const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd6e1de, metalness: .62, roughness: .27, flatShading: true });
const bodyDark = new THREE.MeshStandardMaterial({ color: 0x344a56, metalness: .53, roughness: .3 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x101820, roughness: .94 });
const redLight = new THREE.MeshBasicMaterial({ color: 0xff3048, toneMapped: false });
const blueLight = new THREE.MeshBasicMaterial({ color: 0xc8e9ff, toneMapped: false });
const mirrorMat = new THREE.MeshBasicMaterial({ color: 0x526d7a });
let seed = 48721;
function rnd() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }
const clamp = THREE.MathUtils.clamp;
export function roadAt(s) {
  const x = 17 * Math.sin(s * .014) + 13 * Math.sin(s * .032 + .5) + 7 * Math.sin(s * .058 + 1.4);
  const dx = 17 * .014 * Math.cos(s * .014) + 13 * .032 * Math.cos(s * .032 + .5) + 7 * .058 * Math.cos(s * .058 + 1.4);
  const y = 1.1 * Math.sin(s * .014) - s * .012;
  const heading = -Math.atan(dx);
  return { x, y, z: -s, dx, heading, rightX: Math.cos(heading), rightZ: -Math.sin(heading) };
}
export function roadPos(s, side = 0, elevation = 0) {
  const p = roadAt(s);
  return new THREE.Vector3(p.x + side * p.rightX, p.y + elevation, p.z + side * p.rightZ);
}
function box(parent, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x,y,z); parent.add(m); return m;
}
function roadRibbon(scene, side1, side2, mat, elevation = 0, step = 3) {
  const verts = [], normals = [], uvs = [], indices = [];
  for (let s = 0; s <= TRACK_LENGTH; s += step) {
    const p = roadAt(s);
    for (const side of [side1, side2]) {
      verts.push(p.x + p.rightX * side, p.y + elevation, p.z + p.rightZ * side);
      normals.push(0,1,0); uvs.push(side / 8, s / 9);
    }
    if (s > 0) { const n = verts.length / 3; indices.push(n-4,n-2,n-3,n-3,n-2,n-1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2)); g.setIndex(indices);
  const mesh = new THREE.Mesh(g,mat); mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
function plankBetween(scene,a,b,material,width,height) {
  const mid = a.clone().add(b).multiplyScalar(.5); const delta = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width,height,delta.length()), material);
  mesh.position.copy(mid); mesh.rotation.y = Math.atan2(-delta.x,-delta.z); scene.add(mesh); return mesh;
}
function roadside(scene) {
  const postGeo = new THREE.BoxGeometry(.14,.9,.17);
  const postMesh = new THREE.InstancedMesh(postGeo,railMat,Math.floor(TRACK_LENGTH/7)*2);
  const postDummy = new THREE.Object3D(); let pi = 0;
  const railSegments = [];
  for(let s=7;s<TRACK_LENGTH-8;s+=7){
    for(const side of [-1,1]) {
      const p=roadPos(s,side*7.6,.43);
      postDummy.position.copy(p);postDummy.rotation.y=roadAt(s).heading;postDummy.updateMatrix();postMesh.setMatrixAt(pi++,postDummy.matrix);
      if(s>7){const a=roadPos(s-7,side*7.6,.76),b=roadPos(s,side*7.6,.76);railSegments.push({a,b});}
    }
  }
  postMesh.count=pi;scene.add(postMesh);
  const railGeo = new THREE.BoxGeometry(.12,.23,1), rails=new THREE.InstancedMesh(railGeo,railMat,railSegments.length);
  const railDummy=new THREE.Object3D();
  railSegments.forEach(({a,b},i)=>{const delta=b.clone().sub(a);railDummy.position.copy(a).add(b).multiplyScalar(.5);railDummy.rotation.set(0,Math.atan2(-delta.x,-delta.z),0);railDummy.scale.set(1,1,delta.length());railDummy.updateMatrix();rails.setMatrixAt(i,railDummy.matrix);});scene.add(rails);
  const reflectGeo=new THREE.BoxGeometry(.09,.11,.3), reflMesh=new THREE.InstancedMesh(reflectGeo,orange,Math.floor(TRACK_LENGTH/21)*2); let ri=0;
  for(let s=21;s<TRACK_LENGTH-10;s+=21)for(const side of [-1,1]){
    postDummy.position.copy(roadPos(s,side*7.49,.93));postDummy.rotation.y=roadAt(s).heading;postDummy.updateMatrix();reflMesh.setMatrixAt(ri++,postDummy.matrix);
  }reflMesh.count=ri;scene.add(reflMesh);
  // Alternating brake markers and warning chevrons are outside the clear road width.
  for(let s=130;s<TRACK_LENGTH-50;s+=115){
    const p=roadAt(s);const sign=new THREE.Group();sign.position.copy(roadPos(s,8.2,0));sign.rotation.y=p.heading;
    box(sign,darkMetal,.10,2.65,.10,0,1.3,0);
    box(sign,orange,.13,.65,1.4,0,2.35,0);
    for(let k=-1;k<=1;k++){
      const stripe=box(sign,darkMetal,.15,.5,.13,0,2.35,k*.43);stripe.rotation.x=-.65;
    }scene.add(sign);
  }
  const lampGeo=new THREE.CylinderGeometry(.09,.14,6.7,6), lamps=[];
  for(let s=55;s<TRACK_LENGTH-25;s+=78){
    const side=(Math.floor(s/78)%2===0?1:-1);
    const group=new THREE.Group();group.position.copy(roadPos(s,side*9.2,0));group.rotation.y=roadAt(s).heading;
    const pole=new THREE.Mesh(lampGeo,darkMetal);pole.position.y=3.35;group.add(pole);
    box(group,darkMetal,.12,.13,2,0,6.65,-.7);
    const bulb=new THREE.Mesh(new THREE.BoxGeometry(.44,.1,.8),new THREE.MeshBasicMaterial({color:0xffc181,toneMapped:false}));bulb.position.set(0,6.53,-1.35);group.add(bulb);
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),color:0xffb56e,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));halo.scale.set(5,5,1);halo.position.copy(bulb.position);group.add(halo);
    scene.add(group);lamps.push({s,point:group.localToWorld(bulb.position.clone())});
  }
  return lamps;
}
let glowMap;
function glowTexture(){if(glowMap)return glowMap;const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const c=canvas.getContext('2d');const grad=c.createRadialGradient(32,32,1,32,32,32);grad.addColorStop(0,'rgba(255,255,255,.8)');grad.addColorStop(.15,'rgba(255,228,185,.45)');grad.addColorStop(1,'rgba(255,170,80,0)');c.fillStyle=grad;c.fillRect(0,0,64,64);glowMap=new THREE.CanvasTexture(canvas);return glowMap;}
function vegetation(scene) {
  const trunkGeo=new THREE.CylinderGeometry(.1,.2,1,5),leafGeo=new THREE.ConeGeometry(1,3.8,5);
  const obj=new THREE.Object3D();
  // Small instanced batches let the frustum reject whole stretches of forest.
  for(let chunkStart=0;chunkStart<TRACK_LENGTH;chunkStart+=110){
    const trunks=new THREE.InstancedMesh(trunkGeo,darkMetal,70);
    const foliageA=new THREE.InstancedMesh(leafGeo,pineA,70),foliageB=new THREE.InstancedMesh(leafGeo,pineB,70);
    let a=0,b=0,ti=0;
    for(let s=chunkStart+5;s<Math.min(TRACK_LENGTH,chunkStart+110);s+=4.3)for(const side of [-1,1]){
      if(rnd()<.35)continue;
      const distance=10+rnd()*35,p=roadPos(s+(rnd()-.5)*5,side*distance,-.35);
      const size=.8+rnd()*1.7;obj.position.copy(p);obj.position.y+=.5*size;obj.scale.set(size,size,size);obj.rotation.set(0,rnd()*6,0);obj.updateMatrix();trunks.setMatrixAt(ti++,obj.matrix);
      obj.position.y+=2.15*size;obj.updateMatrix();if(rnd()>.48)foliageA.setMatrixAt(a++,obj.matrix);else foliageB.setMatrixAt(b++,obj.matrix);
    }
    trunks.count=ti;foliageA.count=a;foliageB.count=b;
    trunks.computeBoundingSphere();foliageA.computeBoundingSphere();foliageB.computeBoundingSphere();
    scene.add(trunks,foliageA,foliageB);
  }
  const hillGeo=new THREE.ConeGeometry(1,1,6);
  for(let s=0;s<TRACK_LENGTH;s+=68)for(const side of [-1,1]){
    const m=new THREE.Mesh(hillGeo,rock),w=30+rnd()*45,h=22+rnd()*46;
    m.scale.set(w,h,w*.85);m.position.copy(roadPos(s,side*(52+rnd()*20),-3+h*.22));m.rotation.y=rnd()*3;scene.add(m);
  }
}
function roadMarks(scene){
  roadRibbon(scene,-9.2,-6.5,shoulder,-.13,5);roadRibbon(scene,6.5,9.2,shoulder,-.13,5);
  roadRibbon(scene,-ROAD_HALF,ROAD_HALF,asphalt,.015,2);
  roadRibbon(scene,-ROAD_HALF+.35,-ROAD_HALF+.55,edgeGlow,.034,4);
  roadRibbon(scene,ROAD_HALF-.55,ROAD_HALF-.35,edgeGlow,.034,4);
  // Imperfect reflective road patches read as wet asphalt without heavy postprocessing.
  const glintCanvas=document.createElement('canvas');glintCanvas.width=128;glintCanvas.height=128;const pc=glintCanvas.getContext('2d');
  const grd=pc.createRadialGradient(64,64,5,64,64,62);grd.addColorStop(0,'rgba(159,194,213,.65)');grd.addColorStop(.4,'rgba(108,151,174,.23)');grd.addColorStop(1,'rgba(86,132,157,0)');pc.fillStyle=grd;pc.fillRect(0,0,128,128);
  const puddleMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(glintCanvas),transparent:true,opacity:.44,depthWrite:false,side:THREE.DoubleSide});
  const puddles=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),puddleMat,350),dummy=new THREE.Object3D();let count=0;
  for(let s=18;s<TRACK_LENGTH-5;s+=5){if(rnd()>.77)continue;const p=roadPos(s,(rnd()-.5)*9,.043);dummy.position.copy(p);dummy.rotation.set(-Math.PI/2,0,roadAt(s).heading);dummy.scale.set(.22+rnd()*.95,1.6+rnd()*5,1);dummy.updateMatrix();puddles.setMatrixAt(count++,dummy.matrix);}
  puddles.count=count;scene.add(puddles);
  const pools=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(glintCanvas),color:0xffbb81,transparent:true,opacity:.48,depthWrite:false,side:THREE.DoubleSide}),Math.floor(TRACK_LENGTH/78)+1);
  let poolCount=0;for(let dist=55;dist<TRACK_LENGTH-25;dist+=78){dummy.position.copy(roadPos(dist,0,.055));dummy.rotation.set(-Math.PI/2,0,roadAt(dist).heading);dummy.scale.set(8,14,1);dummy.updateMatrix();pools.setMatrixAt(poolCount++,dummy.matrix);}pools.count=poolCount;scene.add(pools);
  const dashMat=new THREE.MeshBasicMaterial({color:0xd7e4dc});const dashGeo=new THREE.BoxGeometry(.10,.018,3.5);const dashes=new THREE.InstancedMesh(dashGeo,dashMat,Math.floor(TRACK_LENGTH/11));let i=0;
  for(let s=11;s<TRACK_LENGTH;s+=11){dummy.position.copy(roadPos(s,0,.045));dummy.rotation.set(0,roadAt(s).heading,0);dummy.scale.set(1,1,1);dummy.updateMatrix();dashes.setMatrixAt(i++,dummy.matrix);}dashes.count=i;scene.add(dashes);
  // Open drainage curb: raised only outside the driving line.
  roadRibbon(scene,-6.85,-6.47,new THREE.MeshStandardMaterial({color:0x41525b,roughness:.8,side:THREE.DoubleSide}),.02,4);
}
export function createWorld(scene){
  scene.background=new THREE.Color(0x0a1a2b);scene.fog=new THREE.FogExp2(0x0c1d2a,.012);
  scene.add(new THREE.HemisphereLight(0x6484a7,0x0d151d,2.1));
  const moon=new THREE.DirectionalLight(0x7da6ca,1.8);moon.position.set(-50,80,-65);scene.add(moon);
  roadMarks(scene);vegetation(scene);const lamps=roadside(scene);
  const activeLamps=Array.from({length:1},()=>{const l=new THREE.PointLight(0xffae69,32,32,2);scene.add(l);return l;});
  return {updateLights(s){const nearby=lamps.filter(l=>Math.abs(l.s-s)<110).sort((a,b)=>Math.abs(a.s-s)-Math.abs(b.s-s));activeLamps.forEach((light,i)=>{const l=nearby[i];light.intensity=l?32:0;if(l)light.position.copy(l.point);});}};
}
export function createCar(scene){
  const root=new THREE.Group(),shell=new THREE.Group();root.add(shell);scene.add(root);
  const chassis=box(shell,bodyMat,2.18,.52,4.45,0,.74,0);chassis.castShadow=true;
  const outlineMat=new THREE.MeshBasicMaterial({color:0x09121c,side:THREE.BackSide});
  const outline=box(shell,outlineMat,2.25,.57,4.52,0,.74,0);outline.renderOrder=1;
  box(shell,bodyMat,2.05,.13,1.65,0,1.02,-1.17);
  const cabin=box(shell,bodyMat,1.79,.66,2.04,0,1.28,.26);cabin.castShadow=true;
  box(shell,outlineMat,1.84,.71,2.10,0,1.28,.26);
  // Angled front/rear glass and side window panels.
  const windshield=box(shell,glass,1.65,.015,.85,0,1.64,-.7);windshield.rotation.x=-.62;
  const rearWindow=box(shell,glass,1.62,.015,.64,0,1.60,1.13);rearWindow.rotation.x=.59;
  for(const side of [-1,1]){
    const window=box(shell,glass,.02,.43,1.13,side*.91,1.43,.17);
    box(shell,bodyDark,.09,.05,1.2,side*.94,1.16,.18);
    box(shell,bodyMat,.34,.16,.38,side*1.12,1.12,-.73);
    box(shell,bodyDark,.11,.31,3.4,side*1.08,.65,.06);
    const skirt=box(shell,bodyDark,.16,.16,2.6,side*1.04,.43,.12);
    box(shell,blueLight,.54,.19,.09,side*.71,.92,-2.23);
    box(shell,redLight,.60,.18,.12,side*.71,.87,2.24);
    const pop=box(shell,bodyMat,.72,.18,.42,side*.70,1.04,-1.78);pop.rotation.x=-.16;
    if(side===-1){const light=new THREE.SpotLight(0xc8eaff,175,105,.62,.8,1.5);light.position.set(0,1.1,-2.1);light.target.position.set(0,.1,-31);shell.add(light,light.target);}
    const flare=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),color:0xa9d9ff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));flare.position.set(side*.70,.97,-2.35);flare.scale.set(1.1,.8,1);shell.add(flare);
    const tailGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),color:0xff3449,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));tailGlow.position.set(side*.72,.87,2.35);tailGlow.scale.set(1.25,.7,1);shell.add(tailGlow);
  }
  box(shell,bodyDark,2.2,.18,.28,0,.54,-2.16);
  box(shell,bodyDark,2.2,.2,.35,0,.52,2.18);
  box(shell,bodyDark,1.92,.07,.43,0,1.49,2.05);
  for(const side of [-1,1])box(shell,bodyDark,.11,.3,.08,side*.84,1.32,2.0);
  box(shell,bodyDark,.73,.13,.13,0,.79,-2.26);
  const wheels=[];
  for(const side of [-1,1])for(const z of [-1.46,1.45]){
    const pivot=new THREE.Group();pivot.position.set(side*1.09,.51,z);shell.add(pivot);
    const tire=new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,.26,16),rubber);tire.rotation.z=Math.PI/2;pivot.add(tire);
    const rim=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.274,10),mirrorMat);rim.rotation.z=Math.PI/2;pivot.add(rim);wheels.push({pivot,tire,rim,z});
  }
  const exhaust=box(shell,mirrorMat,.18,.16,.45,-.63,.48,2.38);
  const flame=new THREE.Mesh(new THREE.ConeGeometry(.18,.82,7),new THREE.MeshBasicMaterial({color:0x5ccfff,transparent:true,opacity:.86,depthWrite:false}));flame.rotation.x=Math.PI/2;flame.position.set(-.63,.45,2.82);flame.visible=false;shell.add(flame);
  const trailGeo=new THREE.BufferGeometry(),trailPositions=new Float32Array(36*3);
  trailGeo.setAttribute('position',new THREE.BufferAttribute(trailPositions,3));
  const trails=new THREE.LineSegments(trailGeo,new THREE.LineBasicMaterial({color:0xff3746,transparent:true,opacity:.58,blending:THREE.AdditiveBlending,depthWrite:false}));
  scene.add(trails);
  return {root,shell,wheels,flame,exhaust,trails,trailPositions};
}
export function createRain(scene,camera){
  const count=1350,positions=new Float32Array(count*3),speeds=new Float32Array(count);
  for(let i=0;i<count;i++){positions[3*i]=(rnd()-.5)*92;positions[3*i+1]=rnd()*37-9;positions[3*i+2]=(rnd()-.5)*92;speeds[i]=18+rnd()*20;}
  const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const material=new THREE.PointsMaterial({color:0xa4c5d4,size:.095,transparent:true,opacity:.46,depthWrite:false,sizeAttenuation:true});
  const points=new THREE.Points(geom,material);scene.add(points);
  const streaks=[];const streakGeo=new THREE.BufferGeometry(),verts=new Float32Array(280*6);
  for(let i=0;i<280;i++)streaks.push({x:(rnd()-.5)*65,y:rnd()*25-5,z:(rnd()-.5)*65,speed:16+rnd()*20});
  streakGeo.setAttribute('position',new THREE.BufferAttribute(verts,3));const lines=new THREE.LineSegments(streakGeo,new THREE.LineBasicMaterial({color:0x80a7b9,transparent:true,opacity:.21,depthWrite:false}));scene.add(lines);
  return {update(dt){const c=camera.position;points.position.copy(c);lines.position.copy(c);for(let i=0;i<count;i++){positions[i*3+1]-=speeds[i]*dt;if(positions[i*3+1]<-10)positions[i*3+1]+=40;}geom.attributes.position.needsUpdate=true;for(let i=0;i<streaks.length;i++){const st=streaks[i];st.y-=st.speed*dt;if(st.y<-8)st.y+=32;const n=i*6;verts[n]=st.x;verts[n+1]=st.y;verts[n+2]=st.z;verts[n+3]=st.x-.28;verts[n+4]=st.y-1.0;verts[n+5]=st.z+.35;}streakGeo.attributes.position.needsUpdate=true;}};
}
export function createEffects(scene){
  const sparkMat=new THREE.MeshBasicMaterial({color:0xffaa63,transparent:true,opacity:.95,depthWrite:false}),sparkGeo=new THREE.BoxGeometry(.045,.045,.28);
  const sparks=Array.from({length:28},()=>{const m=new THREE.Mesh(sparkGeo,sparkMat);scene.add(m);return {mesh:m,life:0,velocity:new THREE.Vector3()};});
  const smokeMat=new THREE.SpriteMaterial({map:glowTexture(),color:0xb0c5d0,transparent:true,opacity:.2,depthWrite:false});
  const smokes=Array.from({length:35},()=>{const m=new THREE.Sprite(smokeMat.clone());m.visible=false;scene.add(m);return {mesh:m,life:0};});
  let sparkCursor=0,smokeCursor=0;
  return {
    spark(position){for(let j=0;j<5;j++){const p=sparks[sparkCursor++%sparks.length];p.life=.3+rnd()*.35;p.mesh.position.copy(position);p.mesh.visible=true;p.velocity.set((rnd()-.5)*7,2+rnd()*4,(rnd()-.5)*7);p.mesh.rotation.y=rnd()*6;}},
    smoke(position){const p=smokes[smokeCursor++%smokes.length];p.mesh.position.copy(position);p.mesh.scale.setScalar(.5+rnd()*.45);p.mesh.material.opacity=.15;p.life=.55;p.mesh.visible=true;},
    update(dt){for(const p of sparks){if(p.life<=0)continue;p.life-=dt;p.mesh.position.addScaledVector(p.velocity,dt);p.velocity.y-=14*dt;p.mesh.visible=p.life>0;}for(const p of smokes){if(p.life<=0)continue;p.life-=dt;p.mesh.position.y+=dt*.4;p.mesh.scale.multiplyScalar(1+dt*1.1);p.mesh.material.opacity=Math.max(0,p.life*.25);p.mesh.visible=p.life>0;}}
  };
}
