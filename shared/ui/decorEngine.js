import { decorShader } from './decors.js';
import { PICTURES } from './shopDecors.js';

// Un seul moteur pour toute la page : chaque décor s'y dessine, puis se recopie dans son
// canvas. Un téléphone qui peine reçoit moins de points, puis moins d'images.
const FPS = 30, STILL = 7.5; // l'instant montré quand rien ne doit bouger
const shown = new Map(); // canvas → { id, seat, seen, start }
const pictures = new Map(); // décor → son image sur la carte graphique, ou null tant qu'elle charge
let gl, board, programs = new Map(), frame = 0, last = 0, quality = 1, late = 0;

function start() {
  board = document.createElement('canvas');
  gl = board.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('pas de carte graphique');
  board.addEventListener('webglcontextlost', () => { gl = null; programs = new Map(); pictures.clear(); });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}

function program(id) {
  if (!programs.has(id)) {
    const made = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, decorShader(id)]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
    }
    gl.bindAttribLocation(made, 0, 'a');
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(`décor ${id} : ${gl.getAttachedShaders(made).map(s => gl.getShaderInfoLog(s)).join(' ')}`);
    programs.set(id, { made, at: Object.fromEntries(['R', 'O', 'T', 'S', 'B'].map(u => [u, gl.getUniformLocation(made, u)])) });
  }
  return programs.get(id);
}

/** Pose l'image du décor, s'il en a une. Faux tant qu'elle n'est pas là : on redessinera. */
function picture(id) {
  if (!PICTURES[id]) return true;
  if (pictures.get(id)) { gl.bindTexture(gl.TEXTURE_2D, pictures.get(id)); return true; }
  if (pictures.has(id)) return false;
  pictures.set(id, null);
  const image = new window.Image();
  image.onerror = () => pictures.delete(id);
  image.onload = () => {
    if (!gl) return;
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    pictures.set(id, made);
    for (const [canvas, one] of shown) if (one.id === id && one.drawn) paint(canvas, one, 0);
  };
  image.src = PICTURES[id];
  return false;
}

/** La couleur CSS d'un élément, en trois nombres de 0 à 1. */
const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function rgb(color) {
  dot.fillStyle = color;
  dot.fillRect(0, 0, 1, 1);
  return [...dot.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(c => c / 255);
}

function draw(canvas, one, time) {
  if (!gl) start();
  const box = canvas.getBoundingClientRect(), w0 = canvas.offsetWidth, h0 = canvas.offsetHeight;
  if (!w0 || !box.width || !picture(one.id)) return false;
  const scale = Math.min(window.devicePixelRatio, 2, 760 / Math.max(w0, h0)) * quality, w = Math.round(w0 * scale), h = Math.round(h0 * scale);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (board.width < w || board.height < h) { board.width = Math.max(board.width, w); board.height = Math.max(board.height, h); }
  const style = getComputedStyle(canvas), seat = style.color + style.backgroundColor;
  if (one.seat !== seat) { one.seat = seat; one.S = rgb(style.color); one.B = rgb(style.backgroundColor); }
  const { made, at } = program(one.id);
  gl.useProgram(made);
  gl.viewport(0, 0, w, h);
  gl.uniform2f(at.R, w, h);
  gl.uniform2f(at.O, parseFloat(style.getPropertyValue('--decor-x')) || 0.53, 1 - (parseFloat(style.getPropertyValue('--decor-y')) || 0.38));
  gl.uniform1f(at.T, time);
  gl.uniform3fv(at.S, one.S);
  gl.uniform3fv(at.B, one.B);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  canvas.getContext('2d').drawImage(board, 0, board.height - h, w, h, 0, 0, w, h);
  return true;
}

// Un décor jamais dessiné demande un long calcul au téléphone : un par image, pas tous d'un coup.
const waiting = new Set();
let next = 0;
function firsts() {
  const [canvas] = waiting;
  waiting.delete(canvas);
  next = waiting.size ? window.requestAnimationFrame(firsts) : 0;
  const one = shown.get(canvas);
  if (one) { one.drawn = true; one.start = window.performance.now(); paint(canvas, one, 0); }
}

function loop(now) {
  frame = window.requestAnimationFrame(loop);
  if (now - last < 1000 / FPS - 4) return;
  // Trop lent, souvent : moins de points.
  late = Math.max(0, late + (now - last > 75 && now - last < 1000 ? 1 : -0.25));
  if (late > 12 && quality > 0.35) { quality *= 0.7; late = 0; }
  last = now;
  for (const [canvas, one] of shown) if (one.seen && one.moving && one.drawn) paint(canvas, one, (now - one.start) / 1000);
}
function paint(canvas, one, time) {
  try { if (draw(canvas, one, time + one.from)) one.ready?.(); } catch (error) { shown.delete(canvas); one.ready = null; if (import.meta.env?.DEV) window.console.error(error); }
}

const sight = new window.IntersectionObserver(entries => {
  entries.forEach(({ target, isIntersecting }) => { 
    const one = shown.get(target);
    if (!one) return;
    one.seen = isIntersecting;
    if (isIntersecting && !one.drawn) waiting.add(target); else waiting.delete(target);
  });
  if (waiting.size && !next) next = window.requestAnimationFrame(firsts);
  window.cancelAnimationFrame(frame);
  if ([...shown.values()].some(o => o.seen && o.moving)) frame = window.requestAnimationFrame(loop);
});

/** Fait vivre un décor dans un canvas. Rend de quoi l'arrêter. */
export function showDecor(canvas, id, { moving, ready }) {
  const one = { id, moving, ready, seen: false, start: window.performance.now(), from: STILL };
  shown.set(canvas, one);
  const resized = new window.ResizeObserver(() => { if (shown.has(canvas) && one.drawn && !one.moving) paint(canvas, one, 0); });
  resized.observe(canvas);
  sight.observe(canvas);
  return () => { shown.delete(canvas); sight.unobserve(canvas); resized.disconnect(); };
}
