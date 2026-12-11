/* WAR AGAIN GLB runtime: match character replacement layer + clickable animation preview. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const VD = window.VD = window.VD || {};
const loader = new GLTFLoader();
const canvas = document.createElement('canvas');
canvas.id = 'war-again-glb-layer';
Object.assign(canvas.style, { position:'fixed', inset:'0', width:'100%', height:'100%', pointerEvents:'none', zIndex:'2' });
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xdcecff, 0x343b46, 2.0));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(4, 8, 5); scene.add(key);
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 2500);
camera.matrixAutoUpdate = false;
let active = null, mixer = null, activeAction = null, clips = [], lastWidth = 0, lastHeight = 0;
const cache = new Map();

function resize() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  if (w !== lastWidth || h !== lastHeight) {
    lastWidth=w; lastHeight=h;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
  }
}
function fitModel(root) {
  const bounds = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(); bounds.getSize(size);
  const scale = 1.8 / Math.max(size.y, 0.001);
  root.scale.setScalar(scale);
  const b2 = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3(); b2.getCenter(center);
  root.position.sub(center);
}
function makeAnimationButtons(names) {
  let panel = document.getElementById('war-again-animation-panel');
  if (!panel) {
    panel = document.createElement('section');
    panel.id='war-again-animation-panel';
    Object.assign(panel.style,{position:'fixed',right:'14px',bottom:'14px',zIndex:'1000',maxWidth:'min(360px,48vw)',maxHeight:'35vh',overflow:'auto',padding:'12px',border:'1px solid #526174',borderRadius:'12px',background:'rgba(8,13,22,.94)',color:'#fff',font:'12px Arial',display:'none',pointerEvents:'auto'});
    document.body.appendChild(panel);
  }
  panel.innerHTML='<div style="font-weight:900;color:#fbbf24;margin-bottom:8px">WAR AGAIN · CHARACTER ANIMATIONS</div>';
  if (!names.length) { panel.insertAdjacentHTML('beforeend','<span>No animation clips found in this GLB.</span>'); return; }
  names.forEach((name,i)=>{
    const btn=document.createElement('button'); btn.type='button'; btn.textContent=name;
    Object.assign(btn.style,{display:'block',width:'100%',margin:'4px 0',padding:'8px',border:'1px solid #64748b',borderRadius:'7px',background:'#182334',color:'#fff',textAlign:'left',cursor:'pointer'});
    btn.addEventListener('click',()=>playClip(i));
    panel.appendChild(btn);
  });
}
function playClip(index) {
  if (!mixer || !clips[index]) return;
  if (activeAction) activeAction.fadeOut(0.12);
  activeAction=mixer.clipAction(clips[index]);
  activeAction.reset().fadeIn(0.12).play();
}
async function load(url='/assets/characters/Athletic_man.glb') {
  if (cache.has(url)) return cache.get(url);
  const promise=new Promise((resolve,reject)=>{
    loader.load(url,gltf=>{
      const root=gltf.scene || gltf.scenes?.[0];
      if (!root) return reject(new Error('GLB has no scene'));
      root.traverse(o=>{
        if (o.isMesh) { o.castShadow=true; o.frustumCulled=false; }
      });
      fitModel(root);
      scene.add(root);
      clips=gltf.animations || [];
      mixer=clips.length ? new THREE.AnimationMixer(root) : null;
      active={root,gltf};
      makeAnimationButtons(clips.map((c,i)=>c.name || 'Animation '+(i+1)));
      if (clips.length) playClip(0);
      resolve(active);
    },undefined,reject);
  });
  cache.set(url,promise);
  promise.catch(()=>cache.delete(url));
  return promise;
}
function setVisible(visible) {
  canvas.style.display=visible?'block':'none';
  const panel=document.getElementById('war-again-animation-panel');
  if(panel) panel.style.display=visible?'block':'none';
}
function renderMatch(dt) {
  if (!active || !VD.Game?.human || !VD.Renderer) return;
  const human=VD.Game.human, r=VD.Renderer;
  const pos=human.pos;
  active.root.position.set(pos.x, pos.y, pos.z);
  active.root.rotation.set(0, human.yaw || 0, 0);
  camera.projectionMatrix.fromArray(r.projMat.m);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.matrixWorldInverse.fromArray(r.viewMat.m);
  camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
  camera.matrixWorldNeedsUpdate=false;
  mixer?.update(Math.min(Math.max(dt || 0,0),0.05));
  resize();
  renderer.render(scene,camera);
}
VD.GLBCCharacter={load,play:playClip,isLoaded:()=>!!active,clips:()=>clips.map((c,i)=>({index:i,name:c.name||'Animation '+(i+1),duration:c.duration})),showAnimations:()=>setVisible(true),hideAnimations:()=>setVisible(false),renderMatch};
window.addEventListener('resize',resize);
load().then(()=>console.info('WAR AGAIN GLB character loaded:',clips.length,'animation clips')).catch(err=>console.warn('WAR AGAIN GLB not loaded; using built-in operator:',err));
