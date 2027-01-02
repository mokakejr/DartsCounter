import { SHOP_SCENES } from './shopDecors.js';

// Les décors gagnés : des fonds vivants derrière le perso, dessinés par la carte
// graphique (decorEngine.js). Un décor = une fonction GLSL qui rend une couleur.
//   p : le point, la tête du perso en 0, y vers le haut, 1 = le petit côté
//   T : le temps en secondes · S : la couleur du joueur · B : le fond du site
export const COMMON = `
precision highp float;
uniform vec2 R, O; uniform float T; uniform vec3 S, B; uniform sampler2D A;
const float PI = 3.14159265, TAU = 6.2831853;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { float n = hash(p); return vec2(n, hash(p + n + 7.3)); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot(.6) * p * 2.03 + 11.; a *= .5; } return v; }
// Les éclats d'un cristal : xy = vers le centre de l'éclat, z = son numéro, w = la distance au bord.
vec4 shards(vec2 p, float t) {
  vec2 n = floor(p), f = fract(p), mr = vec2(0), mg = vec2(0); float md = 8., id = 0., e = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), h = hash2(n + g), r = g + .5 + .42 * sin(t + TAU * h) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; id = hash(n + g + 3.1); }
  }
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(i, j), h = hash2(n + g), r = g + .5 + .42 * sin(t + TAU * h) - f;
    if (dot(mr - r, mr - r) > 1e-4) e = min(e, dot(.5 * (mr + r), normalize(r - mr)));
  }
  return vec4(mr, id, e);
}
// Un éclat de lumière à quatre branches.
float flare(vec2 p, float s) { p = abs(p) / s; return smoothstep(1., 0., length(p)) * .5 + smoothstep(1., 0., p.x + p.y * 14.) + smoothstep(1., 0., p.y + p.x * 14.); }
// Un champ d'étincelles qui s'allument et s'éteignent.
float twinkle(vec2 p, float k, float s) {
  p *= k; vec2 i = floor(p), h = hash2(i); float t = fract(T * (.14 + .2 * h.x) + h.y);
  return step(.62, hash(i + 5.)) * pow(sin(PI * t), 6.) * flare(fract(p) - .25 - .5 * h, s);
}
// Des braises qui montent.
float embers(vec2 p, float k, float speed, float seed) {
  p.y -= T * speed; p *= k; float col = floor(p.x); p.y += hash(col + seed) * 9.; vec2 i = vec2(col, floor(p.y)), h = hash2(i + seed);
  vec2 q = fract(p) - .5 - vec2(.28 * sin(T * (1. + h.x) + h.y * TAU), .25 * (h.y - .5));
  return step(.45, hash(i + seed + 2.)) * smoothstep(.03 + .09 * h.x, 0., length(q)) * (.6 + .4 * sin(T * 7. * h.y + h.x * 9.));
}
// Une crête de montagnes, entre 0 et 1, puis le côté au soleil d'un versant, à la profondeur d.
float peaks(float x) { float h = 0., a = .5; for (int i = 0; i < 5; i++) { h += a * (1. - abs(sin(x * PI))); x = x * 2.13 + .37; a *= .42; } return h; }
float sunny(float x, float d) {
  float a = fract(x + .5) - .5, b = fract(x * 2.13 + .87) - .5, z = noise(vec2(d * 13., floor(x + .5))) * .2 + noise(vec2(d * 41., 3.)) * .05 - .12;
  return mix(smoothstep(.012, -.012, a + z * min(1., d * 6.)), smoothstep(.02, -.02, b + z * 1.6), .3);
}
vec3 dark(float k) { return mix(B, S, k); }
`;

const SCENES = {
  // Des projecteurs qui balaient, et la poussière dedans.
  projecteurs: `
    float a = atan(p.x, p.y), r = length(p);
    float one = smoothstep(-.1, .5, sin(a * 7. + T * .22)), two = smoothstep(.1, .9, sin(a * 11. - T * .31 + 1.));
    float beam = (one * .62 + two * .42) * smoothstep(0., .25, r);
    vec3 c = mix(dark(.34), S, beam * (.95 - .35 * r)) + S * .35 * smoothstep(.75, 0., r);
    return c + mix(S, vec3(1), .6) * (twinkle(p + T * .01, 9., .16) + twinkle(p * 1.3 - T * .014, 7., .13)) * (.35 + beam);`,

  // La cible devient un tunnel : on fonce dedans.
  tunnel: `
    float r = length(p), a = atan(p.x, p.y) / TAU * 20. + .3 * sin(T * .3);
    float z = .55 / max(r, .02) + T * .55, ring = floor(z), f = fract(z);
    float sect = step(.5, fract((a + ring * .5) * .5)), thin = step(.74, f);
    vec3 c = mix(dark(.22), mix(S, B, .28), sect);
    c = mix(c, mix(mix(S, vec3(1), .32), dark(.5), sect), thin);
    c *= .55 + .55 * smoothstep(0., .1, f) * (1. - .35 * f);
    c *= smoothstep(.03, .42, r);
    return c + S * .5 * smoothstep(.34, 0., r);`,

  // Tout file, comme une fléchette qu'on suit.
  vitesse: `
    vec2 q = rot(-.42) * p; vec3 c = mix(dark(.3), dark(.62), smoothstep(-.7, .8, q.x + q.y * .4));
    for (float k = 0.; k < 4.; k++) {
      float n = 7. + k * 6., y = q.y * n + k * 3.7, l = floor(y), h = hash(l + k * 31.), v = .5 + 1.5 * h;
      float x = fract(q.x * (.34 + .2 * h) - T * v * .42 + h * 7.), e = abs(fract(y) - .5);
      float s = smoothstep(.0, .75, x) * smoothstep(1., .985, x) * smoothstep(.46, .3, e) * step(.35, hash(l + k * 9. + 2.));
      c = mix(c, mix(S, vec3(1), .12 + .5 * step(.86, h) + .12 * k), s * (.85 - .13 * k));
    }
    return c;`,

  // Un feu lent, et ses braises.
  braises: `
    vec2 q = p * vec2(1.5, 1.); float n = fbm(vec2(q.x * 2., q.y * 1.5 - T * .32)), m = fbm(q * 2.6 + vec2(n * 2.2, -T * .5));
    float h = m * 1.5 - (p.y + .42) * .85 + .12;
    vec3 c = mix(dark(.16), S * .8, smoothstep(.0, .55, h)); c = mix(c, mix(S, vec3(1., .75, .35), .45), smoothstep(.45, .95, h));
    float e = embers(p, 7., .16, 1.) + embers(p + .3, 11., .11, 4.) * .8 + embers(p - .2, 5., .24, 8.);
    return c + mix(S, vec3(1., .85, .6), .7) * e * 1.5;`,

  // La trame des vieilles BD, traversée par des vagues.
  trame: `
    vec2 q = rot(.5) * p * 15., i = floor(q), f = fract(q) - .5; vec2 w = rot(-.5) * (i + .5) / 15.;
    float v = .5 + .5 * sin(length(w) * 9. - T * 1.3 + 1.6 * sin(w.x * 3. + T * .4));
    float d = length(f) - mix(.1, .62, v * v), u = length(f + vec2(.1, -.1)) - mix(.1, .62, v * v);
    vec3 c = mix(dark(.42), dark(.24), smoothstep(.06, -.06, u));
    return mix(c, mix(mix(S, B, .3), mix(S, vec3(1), .22), v), smoothstep(.05, -.05, d));`,

  // Des courbes de niveau qui coulent, chacune avec son ombre.
  relief: `
    vec2 q = p * 1.25; float f = fbm(q + vec2(T * .05, -T * .035) + .7 * fbm(q * 1.4 - T * .045)) * 8.5, k = floor(f), x = fract(f);
    vec3 c = mix(dark(.16), mix(S, vec3(1), .1), clamp((k - 1.) / 5., 0., 1.));
    c *= .66 + .34 * smoothstep(0., .4, x);
    return c + mix(S, vec3(1), .5) * .4 * smoothstep(.1, .0, x) * step(1., k);`,

  // Une cible en néon : un numéro s'allume, puis un autre.
  neon: `
    float r = length(p), a = atan(p.x, p.y) + PI / 20., s = floor(mod(a / TAU * 20., 20.)), g = 0.;
    float n = abs(fract(a / TAU * 20. + .5) - .5) / 20. * TAU * r;
    float wire = smoothstep(.1, .14, r) * smoothstep(.97, .93, r);
    g += .0032 / (n + .003) * wire;
    for (int i = 0; i < 5; i++) { float R0 = i == 0 ? .12 : i == 1 ? .5 : i == 2 ? .57 : i == 3 ? .87 : .95; g += .0055 / (abs(r - R0) + .004); }
    float beat = T * 1.5, on = 0.;
    for (float k = 0.; k < 4.; k++) { float b = floor(beat) - k, pick = floor(hash(b) * 20.); on += step(abs(s - pick), .1) * exp(-(fract(beat) + k) * .95); }
    float buzz = .9 + .1 * step(.1, noise(vec2(T * 9., 1.)));
    vec3 c = mix(dark(.1), dark(.3), smoothstep(1.2, 0., r)) + S * g * buzz * .85 + vec3(1) * max(0., g - .8) * .35;
    return c + mix(S, vec3(1), .25) * on * wire * (.5 + .5 * step(.5, r) * step(r, .57) + .4 * step(.87, r));`,

  // La cible en or massif, et la lumière qui glisse dessus.
  cible: `
    float r = length(p), a = atan(p.x, p.y) + T * .05, x = a / TAU * 20. + .5, s = floor(x), f = fract(x);
    float band = r < .09 ? 0. : r < .17 ? 1. : r < .52 ? 2. : r < .6 ? 3. : r < .9 ? 4. : r < .98 ? 5. : 6.;
    float alt = mod(s + band, 2.), edge = min(min(f, 1. - f) * r * .31, .05);
    for (int i = 0; i < 6; i++) { float R0 = i == 0 ? .09 : i == 1 ? .17 : i == 2 ? .52 : i == 3 ? .6 : i == 4 ? .9 : .98; edge = min(edge, abs(r - R0)); }
    float sheen = pow(.5 + .5 * cos(a * 2. - T * .55 + r * 1.8 + alt * 1.1), 5.), fine = noise(vec2(r * 190., 3. + cos(a) * 2.));
    vec3 deep = vec3(.3, .16, .03), gold = vec3(.86, .6, .16), lit = vec3(1., .93, .62);
    vec3 c = mix(deep, gold, .2 + .55 * alt + .12 * fine); c = mix(c, lit, sheen * (.3 + .5 * alt));
    c = mix(mix(lit, gold, .3), c, smoothstep(0., .013, edge));
    return c * (1. - .3 * smoothstep(.4, 1.3, r)) + lit * (twinkle(p, 6., .22) + twinkle(p + 3., 9., .16));`,

  // ── Les rangs : de plus en plus vivants.

  // Bronze : une plaque martelée, qu'on éclaire à la lanterne.
  bronze: `
    vec2 l = vec2(sin(T * .5), .5 + .35 * cos(T * .37)) * .7, g = vec2(0);
    for (float k = 0.; k < 2.; k++) { vec4 v = shards(rot(k * 1.1 + .2) * p * (5. + k * 3.3) + k * 5., 1.3 + k); g += rot(-k * 1.1 - .2) * v.xy * smoothstep(0., .22, v.w) * (1. - .35 * k); }
    vec3 n = normalize(vec3(g * .95, 1.)), L = normalize(vec3(l - p, .55)); float d = max(dot(n, L), 0.), sp = pow(max(reflect(-L, n).z, 0.), 9.);
    float old = smoothstep(.45, .75, fbm(p * 3.2 + 4.)), lamp = smoothstep(1.35, .1, length(p - l));
    vec3 c = mix(vec3(.12, .05, .02), vec3(.8, .43, .17), d * (.45 + .6 * lamp)); c = mix(c, c * vec3(.5, .8, .68), old * .55);
    return c + vec3(1., .72, .42) * sp * lamp * .8 + vec3(1., .8, .5) * twinkle(p, 6., .13) * .6;`,

  // Argent : de l'acier brossé en cercles, et ses reflets qui tournent.
  argent: `
    float r = length(p), a = atan(p.x, p.y), k = floor(r * 5.2), dir = mod(k, 2.) * 2. - 1., b = a + dir * T * .16 + k * 1.3;
    float br = noise(vec2(r * 240., 3. + cos(b) * 1.5)) * .6 + noise(vec2(r * 90., 3. + sin(b) * 2.)) * .4;
    float s = pow(abs(cos(b * 1.5)), 9.) + .5 * pow(abs(cos(b * 2.5 + 1.)), 16.);
    vec3 c = mix(vec3(.1, .115, .15), vec3(.5, .55, .64), .22 + .42 * br) + vec3(.82, .9, 1.) * s * (.3 + .4 * br);
    float e = fract(r * 5.2); c *= .55 + .45 * smoothstep(0., .07, e) * smoothstep(1., .96, e); c += .3 * smoothstep(.06, .0, abs(e - .1)) * (.3 + s);
    return c + twinkle(p, 5., .16) * vec3(.8, .9, 1.);`,

  // Or : du métal en fusion, qui plisse.
  or: `
    vec2 q = p * 2.1; float t = T * .16;
    for (float i = 1.; i < 6.; i++) { q.x += .62 / i * sin(i * 1.7 * q.y + t * 1.3 + i); q.y += .55 / i * cos(i * 1.5 * q.x - t + i * 2.); }
    float h = .5 + .5 * sin(q.x * 1.6 + q.y * 1.9), g = pow(1. - abs(sin(q.x * 1.3 - q.y * .9 + t)), 5.);
    vec3 c = mix(vec3(.2, .08, .01), vec3(.78, .47, .07), smoothstep(.05, .6, h)); c = mix(c, vec3(1., .82, .36), smoothstep(.55, 1., h));
    return c + vec3(1., .93, .68) * g * .75 + vec3(1., .9, .6) * twinkle(p, 7., .2);`,

  // Platine : une grotte de cristal, chaque face prend la lumière à son tour.
  platine: `
    vec3 c = vec3(0); float glow = 0.;
    for (float k = 0.; k < 3.; k++) {
      vec4 v = shards(rot(k * .9 + .3) * p * (2.3 + k * 1.7) + k * 7. + T * .02 * (k + 1.), 2. + T * .05);
      float a = v.z * TAU, lum = pow(.5 + .5 * sin(a + T * (.5 + v.z * .5)), 3.), tilt = dot(v.xy, vec2(cos(a), sin(a)));
      vec3 face = mix(vec3(.02, .13, .17), vec3(.3, .84, .78), clamp(.2 + .55 * lum + tilt * .9, 0., 1.));
      c += face * (k == 0. ? .62 : k == 1. ? .36 : .2); glow += smoothstep(.045, 0., v.w) * (.22 + .9 * lum) * (k == 0. ? 1. : .4);
    }
    return c + vec3(.78, 1., .95) * glow * .7 + vec3(.9, 1., 1.) * (twinkle(p, 5., .26) + twinkle(p + 2., 8., .18));`,

  // Diamant : on regarde dans la pierre, taillée en brillant, et elle tourne.
  diamant: `
    vec3 c = vec3(0);
    for (int ch = 0; ch < 3; ch++) {
      vec2 q = p * (1. + float(ch) * .035); float l = 0.;
      for (float k = 0.; k < 3.; k++) {
        float n = 8., a = atan(q.x, q.y) + T * (.07 - .05 * k) * (mod(k, 2.) * 2. - 1.) + k * .4, r = length(q) * (1. + k * .55);
        float w = TAU / n, sid = floor(a / w), f = abs(fract(a / w) - .5) * w, x = r * cos(f), y = r * sin(f);
        float fac = floor(x * 3.6 + y * 2.2) + floor(x * 2.4 - y * 4.6) * 3. + sid * 1.7 * step(.28, r) + k * 11.;
        float h = hash(fac); l += pow(.5 + .5 * sin(h * TAU + T * (.55 + h) + float(ch) * .55), 4.) * (.8 - .2 * k) + .12 * h;
      }
      c[ch] = l;
    }
    c = mix(vec3(.015, .07, .22), vec3(.16, .52, .96), clamp(c * .62, 0., 1.)) + vec3(.75, .92, 1.) * pow(clamp(c * .58, 0., 1.4), vec3(3.)) * .8;
    return c + vec3(1) * (twinkle(p, 4., .34) * 1.2 + twinkle(p + 1.7, 6.5, .24) + twinkle(p - 2.3, 10., .15));`,

  // Champion : l'aurore au-dessus de tout le monde, et les étoiles filantes.
  champion: `
    vec3 c = mix(vec3(.01, .07, .09), vec3(.01, .015, .05), smoothstep(-.5, .6, p.y));
    c += vec3(.8, 1., .95) * (twinkle(p, 12., .1) + twinkle(p + 4., 17., .1)) * .9;
    for (float k = 0.; k < 5.; k++) {
      float x = p.x * (1.1 + k * .18) + k * 2.3, w = fbm(vec2(x * 1.5 + T * .07, k + T * .05)) - .5;
      float y = p.y - .3 + k * .15 - w * 1.05, ray = .5 + .5 * noise(vec2(x * 16. + w * 22., T * .55 + k)) + .35 * noise(vec2(x * 48., T));
      float v = smoothstep(-.025, .03, y) * exp(-max(y, 0.) * (3.4 + k * .5));
      vec3 hue = mix(vec3(.05, 1., .6), mix(vec3(.1, .75, 1.), vec3(.62, .3, 1.), smoothstep(.1, .6, y)), smoothstep(.0, .36, y));
      c += hue * v * ray * (.72 - .08 * k);
    }
    float b = floor(T / 3.), h = hash(b), t = fract(T / 3.) * 3.; vec2 o = vec2(-.7 + h * .9, .55) + vec2(1., -.42) * t * 1.5, q = rot(.4) * (p - o);
    return c + vec3(.85, 1., .95) * smoothstep(.006, 0., abs(q.y)) * smoothstep(-.42, 0., q.x) * step(q.x, 0.) * smoothstep(.8, .3, t);`,

  // Grand champion : une galaxie qui tourne autour de lui, et la foudre.
  legende: `
    float r = length(p * vec2(1., 1.18)) + .001, a = atan(p.x, p.y * 1.18); vec3 c = vec3(.018, .008, .045);
    for (float k = 0.; k < 4.; k++) {
      float z = fract(k / 4. + T * .05); vec2 q = rot(z * .7 + k) * p * mix(9., 1.2, z); vec2 i = floor(q * 2.), h = hash2(i + k * 17.);
      c += mix(vec3(.75, .8, 1.), vec3(1., .7, 1.), h.x) * step(.72, h.y) * smoothstep(.1, 0., length(fract(q * 2.) - .3 - .4 * h)) * sin(PI * z) * 1.3;
    }
    float s = a - 3.1 * log(r + .09) - T * .24, arm = pow(.5 + .5 * cos(s * 2.), 2.4);
    vec2 d = vec2(cos(s), sin(s)) * (1. + r); float cl = fbm(d * 2.4 + r * 4.), dust = fbm(d * 5. - r * 3.);
    float gal = (arm * 1.15 + .2) * smoothstep(1.25, .12, r) * (.35 + 1.25 * cl) * (.55 + .75 * dust);
    c += mix(mix(vec3(.16, .2, .95), vec3(.72, .2, 1.), smoothstep(.15, .75, cl + arm * .3)), vec3(1., .5, .78), smoothstep(.5, .05, r) * .75) * gal * 1.55;
    c += vec3(1., .82, .95) * (exp(-r * 6.5) * .9 + .035 / (r + .06)) * (.9 + .1 * sin(T * 2.));
    for (float k = 0.; k < 2.; k++) {
      float e = T * .55 + k * .5, b = floor(e), on = step(.35, hash(b + k * 9.)) * pow(1. - fract(e), 5.) * (.6 + .4 * sin(T * 60.)); float ang = hash(b + 2. + k) * TAU;
      vec2 q = rot(ang) * p; float y = q.y + (fbm(vec2(q.x * 5., b)) - .47) * .34 + (noise(vec2(q.x * 26., b + 3.)) - .5) * .045;
      c += vec3(.8, .68, 1.) * on * step(0., q.x) * (.0042 / (abs(y) + .0025)) * smoothstep(1.1, .2, q.x);
    }
    return c + vec3(1., .9, 1.) * (twinkle(p, 6., .22) + twinkle(p + 3., 10., .14));`,

  ...SHOP_SCENES,
};

export const DECORS = Object.keys(SCENES);
/** Le programme complet d'un décor ; rien pour un décor inconnu. */
export const decorShader = id => SCENES[id] && `${COMMON}
vec3 scene(vec2 p) {${SCENES[id]}
}
void main() { vec2 p = (gl_FragCoord.xy - O * R) / min(R.x, R.y); gl_FragColor = vec4(clamp(scene(p), 0., 1.), 1.); }`;
