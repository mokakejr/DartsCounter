// Le public de la finale : les 14 persos qui acclament, deux instants chacun, éclairés de dos.
// Le site tourne sur :5174 (npm run dev). Puis :
//   node tools/avatars/public.cjs <rig-medium-simulation.glb de KayKit Character Animations> public.png
// et l'image, passée en WebP, va dans shared/ui/finale.webp.
const fs=require('fs'),{chromium}=require('playwright');const R=require('path').resolve(__dirname,'../..')+'/',[,,A,OUT]=process.argv;
(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('console',m=>console.log(m.text().slice(0,300)));await p.route('**/anim.glb',r=>r.fulfill({body:fs.readFileSync(A)}));await p.goto('http://localhost:5174/');
const cells=await p.evaluate(async([R,CW,CH])=>{
const T=await import('/@fs'+R+'pwa-dashboard/node_modules/three/build/three.module.js').catch(e=>{throw e});
const {GLTFLoader}=await import('/@fs'+R+'pwa-dashboard/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
const {MeshoptDecoder}=await import('/@fs'+R+'pwa-dashboard/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js');
const L=()=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);const anim=await L().loadAsync('/anim.glb');
const F='/@fs'+R+'shared/fighters/3d/';const ids=['bull','skeleton-warrior','chat','knight','mage','barbarian','skeleton-minion','druid','engineer','rogue-hooded','skeleton-mage','ranger','rogue','skeleton-rogue'];
const r=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});r.setSize(CW*3,CH*3,false);r.toneMapping=T.NeutralToneMapping;
const out=document.createElement('canvas');out.width=1024;out.height=1024;const g=out.getContext('2d');g.imageSmoothingQuality='high';
const clip=anim.animations.find(a=>a.name==='Cheering');console.log('durée '+clip.duration);
for(let i=0;i<14;i++){const {scene:m}=await L().loadAsync(F+ids[i]+'.glb');const map=await new T.TextureLoader().loadAsync(F+ids[i]+'.'+(1+i%4)+'.webp');map.flipY=false;map.colorSpace=T.SRGBColorSpace;
m.traverse(o=>{if(!o.isMesh)return;o.frustumCulled=false;if(o.material.emissive.getHex()){o.material=new T.MeshBasicMaterial({color:'#8ff0ff',toneMapped:false});return}o.material=new T.MeshPhysicalMaterial({map,roughness:.55,side:T.DoubleSide})});
const s=new T.Scene();s.add(m);s.add(new T.HemisphereLight('#a06bff','#3a1030',1.5));const D=(x,y,z,w,c)=>{const l=new T.DirectionalLight(c,w);l.position.set(x,y,z);l.target.position.set(0,.9,0);s.add(l,l.target)};
D(-2.2,2.2,-2,7,'#ff5a8a');D(2.2,2.4,-2,7,'#5aa0ff');D(0,3,-2.4,4,'#ffe0b0');D(.3,1.2,3,1.1,'#ffd0c0');
const cam=new T.PerspectiveCamera(20,CW/CH,.1,30);cam.position.set(0,1.75,7.4);cam.lookAt(0,1.56,0);cam.fov=15.6;cam.updateProjectionMatrix();
const mix=new T.AnimationMixer(m);mix.clipAction(clip).play();
for(let k=0;k<2;k++){mix.setTime(clip.duration*(k?.52:.27)+i*.0);m.rotation.y=((i*37)%50-25)/57;m.updateMatrixWorld(true);
m.traverse(o=>{if(o.morphTargetDictionary){const d=o.morphTargetDictionary;for(const n in d)o.morphTargetInfluences[d[n]]=n==='machoire'?.9:0}});
const B={};m.traverse(o=>{if(o.isBone)B[o.name.replace(/\W/g,'')]=o});const W=o=>o.getWorldPosition(new T.Vector3());
for(const l of['l','r']){for(const[n,f]of[['lowerarm',2.1],['wrist',1.9]]){const o=B[n+l];o.userData.p??=o.position.clone();o.position.copy(o.userData.p).multiplyScalar(f)}}m.updateMatrixWorld(true);const how=[[34,34],[26,58],[44,24],[30,34],[52,40],[28,40],[22,48]][i%7];
for(const[l,side,a]of[['l',1,how[0]],['r',-1,how[1]]])for(const[n,c,t]of[['upperarm','lowerarm',a+(k?16:0)+14],['lowerarm','wrist',a*.3+(k?16:-2)]]){const b=B[n+l],e=W(B[c+l]).sub(W(b)).normalize(),z=t*Math.PI/180,to=new T.Vector3(side*Math.sin(z),Math.cos(z),.25).applyAxisAngle(new T.Vector3(0,1,0),m.rotation.y).normalize();
const q=b.parent.getWorldQuaternion(new T.Quaternion()),w=new T.Quaternion().setFromUnitVectors(e,to);b.quaternion.premultiply(q.clone().invert().multiply(w).multiply(q));b.updateMatrixWorld(true)}
r.render(s,cam);g.drawImage(r.domElement,(i%7)*CW,((i/7|0)+k*2)*CH,CW,CH)}}
await document.fonts.load('40px Anton');await document.fonts.ready;
const S=[['180','#F6F1E4','#D3122E'],['GAME SHOT','#D3122E','#FFF4DC'],['180','#FFD21F','#151018'],['BULL !','#12924A','#FFF4DC'],['ONE HUNDRED\nAND EIGHTY','#F6F1E4','#151018'],['SALUT\nMAMAN','#2F6BFF','#FFF4DC'],['180','#151018','#FFD21F']];
S.forEach(([t,bg,ink],i)=>{const x=i*CW+6,y=710,w=CW-12,h=88;g.fillStyle=bg;g.beginPath();g.roundRect(x,y,w,h,6);g.fill();g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';const l=t.split('\n');let z=90;do{g.font=--z+'px Anton'}while(Math.max(...l.map(q=>g.measureText(q).width))>w-16||z*l.length*1.12>h+(l.length<2?0:2));l.forEach((q,j)=>g.fillText(q,x+w/2,y+h/2+(j-(l.length-1)/2)*z*1.08+z*.06))});
// le bandeau lumineux, en boucle sur 1024
g.fillStyle='#fff';g.font='58px Anton';g.textAlign='left';const txt='ONE HUNDRED AND EIGHTY  ★  ';const k0=1024/(g.measureText(txt).width*1);g.save();g.scale(k0,1);g.fillText(txt,0,846);g.restore();
g.font='118px Anton';g.textAlign='center';g.fillText('180',150,956);g.fillText('PDC',430,956);
return out.toDataURL('image/png')},[R,146,176]);
fs.writeFileSync(OUT,Buffer.from(cells.split(',')[1],'base64'));await b.close()})()
