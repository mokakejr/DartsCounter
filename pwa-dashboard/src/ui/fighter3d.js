import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { parseFighter } from '../../../shared/ui/fighters.js';
import { partsOf } from './fighterColors.js';

// Les persos en 3D. Chacun a un seul modèle (shared/fighters/3d, tiré par
// tools/avatars/tout.py) : ses quatre poses ne sont que des positions d'os, et un
// même geste s'ajoute à toutes. Ses couleurs sont posées par la carte graphique.
const files = import.meta.glob('../../../shared/fighters/3d/*', { eager: true, query: '?url', import: 'default' });
const file = name => files[`../../../shared/fighters/3d/${name}`];

const TAU = Math.PI * 2;
const rad = deg => (deg * Math.PI) / 180;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const wave = (t, late = 0) => Math.sin(TAU * (t - late)) + Math.sin(TAU * late);
const bump = (t, from, to) => (t > from && t < to ? Math.sin((Math.PI * (t - from)) / (to - from)) ** 2 : 0);

/** Le geste vivant de chaque famille, v de 0 à 1 : il part de la pose et y revient.
 *  Un os = [hoche, penche, monte], en degrés puis en mètres. */
const LIVELY = {
  // Il salue, puis rit à s'en décrocher la mâchoire.
  skeleton: v => {
    const hi = bump(v, 0, 0.5), laugh = bump(v, 0.42, 1), rattle = Math.sin(TAU * 11 * v);
    return {
      chest: [0, 2.5 * hi, 0.012 * laugh * rattle], head: [-7 * laugh, 6 * hi - 3 * laugh, 0],
      'upperarm.r': [0, 13 * hi, 0], 'hand.r': [0, 15 * hi * Math.sin(TAU * 5 * v), 0],
      'upperarm.l': [0, -14 * laugh, 0], 'lowerarm.l': [0, -16 * laugh, 0], lids: 0.45 * laugh, jaw: 0.9 * laugh * rattle,
    };
  },
  // Il fait tourner sa fléchette, prend de l'élan et vise en fermant un œil.
  human: v => {
    const hi = bump(v, 0, 0.55), aim = bump(v, 0.45, 1), hop = bump(v, 0.05, 0.3) + 0.6 * bump(v, 0.3, 0.5);
    return {
      hips: [0, 0, 0.035 * hop], chest: [2 * hi - 4 * aim, 3 * hi, 0], head: [-3 * hi + 4 * aim, 6 * hi - 7 * aim, 0],
      'upperarm.r': [-6 * aim, 12 * hi, 0], 'hand.r': [0, 16 * hi * Math.sin(TAU * 4 * v) - 6 * aim, 0],
      'upperarm.l': [0, -12 * hi + 5 * aim, 0], 'lowerarm.l': [0, -14 * hi, 0], lids: 0.5 * aim,
    };
  },
  // Il baisse les cornes, souffle deux fois et relève la tête d'un coup.
  bull: v => {
    const charge = bump(v, 0, 0.72), snort = bump(v, 0.18, 0.36) + bump(v, 0.38, 0.56), proud = bump(v, 0.66, 1);
    return {
      chest: [6 * charge - 3 * proud, 0, 0.014 * snort], head: [13 * charge + 4 * snort - 8 * proud, 5 * Math.sin(TAU * 2 * v) * charge, 0],
      'upperarm.r': [0, 8 * charge, 0.01 * snort], 'hand.r': [0, 9 * proud, 0], 'upperarm.l': [0, -10 * charge, 0.01 * snort], lids: 0.45 * charge,
    };
  },
  // Il penche la tête d'un côté, de l'autre, et plisse les yeux de plaisir.
  cat: v => {
    const left = bump(v, 0, 0.4), right = bump(v, 0.3, 0.7), purr = bump(v, 0.55, 1);
    return {
      hips: [0, 0, 0.02 * (left + right)], chest: [0, 3 * left - 3 * right, 0.004 * purr * Math.sin(TAU * 14 * v)],
      head: [-3 * purr, 13 * left - 13 * right, 0], 'upperarm.r': [0, 7 * right, 0], 'hand.r': [0, 12 * (left + right) * Math.sin(TAU * 4 * v), 0],
      'upperarm.l': [0, -9 * left, 0], 'lowerarm.l': [0, -12 * left, 0], lids: 0.9 * purr,
    };
  },
};
const kindOf = id => (id.startsWith('skeleton') ? 'skeleton' : id === 'bull' ? 'bull' : id === 'chat' ? 'cat' : 'human');

/** Le mouvement à l'instant s (secondes). Calme : il respire, cligne, se balance. */
function moveAt(id, s, v) {
  const t = s / 3.2, calm = {
    chest: [1.2 * wave(t), 0, 0.012 * wave(t)], head: [-1.5 * wave(t, 0.12), 2.2 * wave(t, 0.1), 0],
    'upperarm.r': [0, 3.5 * wave(t, 0.1), 0], 'hand.r': [0, 4 * wave(t, 0.2), 0],
    'upperarm.l': [0, -4 * wave(t, 0.12), 0], 'lowerarm.l': [0, -4 * wave(t, 0.22), 0],
  };
  const { lids = 0, jaw = 0, ...lively } = v === null ? {} : LIVELY[kindOf(id)](v);
  for (const [bone, move] of Object.entries(lively)) calm[bone] = (calm[bone] ?? [0, 0, 0]).map((x, i) => x + move[i]);
  return { bones: calm, lids: Math.min(1, bump(t % 1, 0.6, 0.7) + lids), jaw: 0.25 * wave(t, 0.1) + jaw };
}

// Un seul moteur pour toute la page : chaque perso s'y dessine puis se recopie dans son canvas.
let engine;
function getEngine() {
  if (engine?.broken) throw new Error('3D indisponible');
  if (engine) return engine;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.domElement.addEventListener('webglcontextlost', () => { engine = null; });
  engine = { renderer, size: 0 };
  renderer.debug.onShaderError = () => { engine.broken = true; };
  return engine;
}

/** Les quatre lampes du rendu Blender, en plus simple. */
function lights(scene, mirror, back) {
  scene.add(new THREE.HemisphereLight('#c4d2ff', '#7f4a6c', 1.9));
  const lamp = (x, y, z, power, color) => {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(mirror ? -x : x, y, z);
    light.target.position.set(0, 0.86, 0);
    scene.add(light, light.target);
    return light;
  };
  const key = lamp(-1.8, 2.56, 2.6, 2.7, '#fff2e0');
  lamp(2.2, 1.06, 1.8, 0.9, '#bfd9ff'); lamp(1.7, 2.06, -1.7, 3 * back, '#ffebd1'); lamp(-1.9, 1.76, -1.5, 2.4 * back, '#99ccff');
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
  Object.assign(key.shadow, { bias: -0.0008, normalBias: 0.012, radius: 7, blurSamples: 12, intensity: 0.72 });
  key.shadow.mapSize.set(1024, 1024);
}

/** La palette du perso a 8 × 4 cases : celles des parties choisies changent de couleur
 *  en gardant leur dégradé. `tint` = une case chacune, rouge, vert, bleu, clarté d'origine (0 : inchangée). */
function paintable(material, tint) {
  material.onBeforeCompile = shader => {
    shader.uniforms.tint = { value: tint };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec4 tint[32];
        vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ivec2 cell = clamp(ivec2(vMapUv * vec2(8., 4.)), ivec2(0), ivec2(7, 3));
        vec4 chosen = tint[cell.y * 8 + cell.x];
        if (chosen.a > 0.) {
          float light = dot(sRGBTransferOETF(vec4(diffuseColor.rgb, 1.)).rgb, vec3(.3, .59, .11));
          diffuseColor.rgb = toLinear(min(vec3(1.), chosen.rgb * pow(light / chosen.a, .8)));
        }`);
  };
  return material;
}

function makeDart() {
  const group = new THREE.Group();
  const paint = (color, metalness = 0, roughness = 0.3) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness });
  const white = paint('#F4F6FB', 0, 0.22), steel = paint('#DCE2EC', 0.9, 0.25), black = paint('#15131C', 0, 0.35), vivid = paint('#fff', 0, 0.28), pale = paint('#fff', 0, 0.28);
  const points = list => list.map(([x, y]) => new THREE.Vector2(x, y));
  const turned = (list, material) => group.add(new THREE.Mesh(new THREE.LatheGeometry(points(list).reverse(), 28), material));
  turned([[0, 0.131], [0.034, 0.13], [0.052, 0.105], [0.055, 0.06]], white);
  turned([[0.055, 0.06], [0.06, 0.05], [0.06, 0.02], [0.055, 0.012]], vivid);
  turned([[0.055, 0.012], [0.05, 0], [0.055, -0.012]], black);
  turned([[0.055, -0.012], [0.06, -0.02], [0.06, -0.05], [0.055, -0.06]], vivid);
  turned([[0.055, -0.06], [0.05, -0.105], [0.03, -0.13], [0, -0.131]], white);
  turned([[0, 0.33], [0.016, 0.2], [0.02, 0.12]], steel);
  turned([[0.024, -0.12], [0.022, -0.36]], black);
  const wing = new THREE.ExtrudeGeometry(new THREE.Shape(points([[0.01, -0.17], [0.15, -0.24], [0.185, -0.4], [0.12, -0.47], [0.01, -0.43]])), { depth: 0.016, bevelEnabled: false });
  wing.translate(0, 0, -0.008);
  for (let i = 0; i < 4; i++) {
    const flight = new THREE.Mesh(wing, i % 2 ? vivid : pale);
    flight.rotation.y = rad(45 + 90 * i);
    group.add(flight);
  }
  group.traverse(o => { o.castShadow = o.receiveShadow = true; });
  group.matrixAutoUpdate = false;
  return { group, paint: hex => { vivid.color.set(hex); pale.color.setRGB(...rgb(hex).map(c => c * 0.68 + 0.26), THREE.SRGBColorSpace); } };
}

const loaded = new Map();
/** Le modèle et ses poses, chargés une fois. En cas d'échec on retentera. */
function load(id) {
  if (!loaded.has(id)) {
    const loading = Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file(`${id}.glb`)),
      fetch(file(`${id}.json`)).then(res => res.json()),
    ]);
    loading.catch(() => loaded.delete(id));
    loaded.set(id, loading);
  }
  return loaded.get(id);
}
const palettes = new Map();
function palette(id, look) {
  const key = `${id}.${look}`;
  if (!palettes.has(key)) {
    const loading = new THREE.TextureLoader().loadAsync(file(`${key}.webp`)).then(texture => {
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    });
    loading.catch(() => palettes.delete(key));
    palettes.set(key, loading);
  }
  return palettes.get(key);
}

const AXIS_X = new THREE.Vector3(1, 0, 0), AXIS_Y = new THREE.Vector3(0, 0, -1);

/** Un perso prêt à bouger : { show(canvas), wear(fighter), draw(secondes, vivant), free() }. */
export async function createFighter(fighter) {
  const { renderer } = getEngine(); // sans carte graphique, ça s'arrête ici : l'image reste
  const { id, look: first } = parseFighter(fighter);
  const [[{ scene: model }, data]] = await Promise.all([load(id), palette(id, first)]);
  const body = clone(model);
  body.updateMatrixWorld(true);
  const bones = {}, rest = {}, faces = [], tint = Array.from({ length: 32 }, () => new THREE.Vector4());
  const materials = new Map(), glow = new THREE.MeshBasicMaterial({ toneMapped: false }), dart = makeDart();
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(18 / 80) * 180) / Math.PI, 1, 0.1, 20);
  body.traverse(o => {
    if (o.isBone) { const name = o.userData.name ?? o.name; bones[name] = o; rest[name] = o.matrixWorld.clone(); }
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    if (o.morphTargetDictionary) faces.push(o);
    if (o.material.emissive.getHex()) { o.material = glow; o.castShadow = false; return; } // les yeux des squelettes
    if (!materials.has(o.material)) {
      const { roughness, clearcoat, clearcoatRoughness } = o.material;
      materials.set(o.material, paintable(new THREE.MeshPhysicalMaterial({ roughness, clearcoat, clearcoatRoughness, side: THREE.DoubleSide }), tint));
    }
    o.material = materials.get(o.material);
  });
  const boneOf = name => (rest[name] ? name : name.replace(/\./g, ''));
  Object.values(bones).forEach(b => { b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; });
  const order = [];
  const follow = parent => Object.keys(data.parent).forEach(n => { if ((data.parent[n] ?? null) === parent) { order.push(n); follow(n); } });
  follow(null);

  let canvas, scene, pose, turn, base, dartBase, mapped;
  function stand(number) {
    pose = data.poses[number - 1];
    turn = new THREE.Matrix4().makeRotationY(rad(pose.turn));
    const back = turn.clone().invert();
    base = Object.fromEntries(order.map(n => [n, back.clone().multiply(new THREE.Matrix4().fromArray(pose.bones[n])).multiply(turn).multiply(rest[boneOf(n)])]));
    dartBase = back.clone().multiply(new THREE.Matrix4().fromArray(pose.dart));
    camera.position.set(...pose.cam);
    camera.lookAt(...pose.target);
    scene = new THREE.Scene();
    lights(scene, pose.mirror, id.endsWith('mage') ? 0.25 : 1); // sous leur grand chapeau, peu de lumière de dos
    scene.add(body, dart.group);
  }

  let worn = {};
  async function wear(next) {
    const { look, pose: number, colors } = parseFighter(next);
    if (look !== worn.look) {
      const map = await palette(id, look);
      materials.forEach(m => { m.map = map; m.needsUpdate = true; });
      mapped = look;
    }
    if (number !== worn.pose) stand(number);
    worn = { look: mapped, pose: number };
    const parts = partsOf(id);
    tint.forEach(t => t.set(0, 0, 0, 0));
    data.cases.forEach((cells, i) => colors[i] && cells.forEach(cell => {
      const [x, y] = cell.split(',').map(Number), light = data.lum[look - 1][cell];
      if (light) tint[y * 8 + x].set(...rgb(colors[i]), light);
    }));
    const eyes = parts.findIndex(p => p.lueur);
    if (eyes >= 0) { // à plat, leur couleur poussée à fond : même un ton sombre éclaire
      const levels = rgb(colors[eyes] ?? parts[eyes].looks[look - 1]), low = Math.min(...levels) / 2, vivid = levels.map(c => (c - low) / Math.max(Math.max(...levels) - low, 1 / 255));
      glow.color.setRGB(...vivid.map(c => c * 0.6 + 0.4), THREE.SRGBColorSpace);
    }
    dart.paint(colors[parts.length - 1] ?? parts.at(-1).looks[look - 1]);
  }

  function draw(seconds, lively = null) {
    const { renderer } = getEngine();
    const move = moveAt(id, seconds, lively), moved = {};
    for (const n of order) {
      const m = (data.parent[n] ? moved[data.parent[n]].clone() : new THREE.Matrix4()).multiply(base[n]);
      if (move.bones[n]) {
        const [nod, lean, rise] = move.bones[n], at = new THREE.Vector3().setFromMatrixPosition(m);
        m.premultiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z))
          .premultiply(new THREE.Matrix4().makeRotationAxis(AXIS_Y, rad(lean)))
          .premultiply(new THREE.Matrix4().makeRotationAxis(AXIS_X, rad(nod)))
          .premultiply(new THREE.Matrix4().makeTranslation(at.x, at.y + rise, at.z));
      }
      moved[n] = m.clone().multiply(base[n].clone().invert());
      bones[boneOf(n)].matrixWorld.multiplyMatrices(turn, m);
    }
    dart.group.matrix.multiplyMatrices(turn, moved[pose.hand]).multiply(dartBase);
    dart.group.matrixWorldNeedsUpdate = true;
    for (const { morphTargetDictionary: names, morphTargetInfluences: shape } of faces) {
      if ('paupiere' in names) shape[names.paupiere] = move.lids;
      if ('machoire' in names) shape[names.machoire] = move.jaw;
    }
    // Le tampon du moteur ne fait que grandir : le changer de taille à chaque perso coûte cher.
    const size = canvas.width;
    if (size > engine.size) { engine.size = size; renderer.setSize(size, size, false); }
    renderer.setViewport(0, 0, size, size);
    renderer.setScissor(0, 0, size, size);
    renderer.setScissorTest(true);
    renderer.render(scene, camera);
    if (engine.broken) throw new Error('3D indisponible'); // l'image fixe revient
    const pen = canvas.getContext('2d');
    pen.setTransform(pose.mirror ? -1 : 1, 0, 0, 1, pose.mirror ? size : 0, 0);
    pen.globalCompositeOperation = 'copy';
    pen.drawImage(renderer.domElement, 0, engine.size - size, size, size, 0, 0, size, size);
  }
  await wear(fighter);
  await renderer.compileAsync(scene, camera); // sans figer la page
  return { show: el => { canvas = el; }, wear, draw, free: () => { glow.dispose(); materials.forEach(m => m.dispose()); dart.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); } };
}

const warm = new Map();
/** Charge un perso et le dessine une fois hors de l'écran : au moment de le montrer, la carte
 *  graphique a déjà tout. On en garde quelques-uns, sinon elle oublierait. */
export function prepare(fighter) {
  const { id } = parseFighter(fighter);
  if (!warm.has(id)) {
    const ready = createFighter(fighter).then(made => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      made.show(canvas);
      made.draw(0);
      return made;
    });
    ready.catch(() => warm.delete(id));
    warm.set(id, ready);
    if (warm.size > 6) { const [oldest, past] = warm.entries().next().value; warm.delete(oldest); past.then(made => made.free(), () => {}); }
  }
  return warm.get(id);
}
