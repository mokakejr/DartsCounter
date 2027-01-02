// Les fonds de la boutique (backend/app/services/shop.py), dans la même langue que decors.js.
import finale from './finale.webp';

/** Les images qu'un fond utilise, en plus de ses calculs (1024 × 1024). */
export const PICTURES = { finale };

export const SHOP_SCENES = {
  // Il avale la lumière ; son disque passe devant et derrière.
  trounoir: `
    vec3 c=vec3(.01,.005,.02); float r=length(p); vec2 l=p*(1.-.11/(r*r+.06)); c+=vec3(.9,.9,1.)*(twinkle(l,13.,.13)+twinkle(l+3.,19.,.12)+step(.985,hash(floor(l*70.)))*.5); vec2 q=rot(.22)*p; vec2 d=vec2(q.x,q.y*4.2); float R0=length(d),a=atan(d.y,d.x); float n=fbm(vec2(R0*9.,1.)+vec2(cos(a+T*1.1/R0*.4),sin(a+T*1.1/R0*.4))*2.5); float disc=smoothstep(.36,.5,R0)*smoothstep(1.25,.55,R0)*(.4+1.3*n); vec3 hot=mix(vec3(1.,.95,.8),vec3(1.,.35,.06),smoothstep(.4,1.05,R0))*(1.2-.5*q.x); float ring=.018/(abs(r-.34)+.006)*(.7+.5*fbm(vec2(a*2.,T))); float sh=smoothstep(.34,.325,r); c=c*(1.-sh)+vec3(1.,.72,.4)*ring*(1.-sh)*.8; float front=step(q.y,0.); c=mix(c,c+hot*disc*1.3,max(front,1.-smoothstep(.345,.33,r))); return c;`,

  // La finale, vue de la scène : tout le public est fait des persos du site (finale.webp :
  // deux images de chacun, les pancartes, puis les textes lumineux).
  finale: `
    float px = 1. / min(R.x, R.y), beat = pow(.5 + .5 * sin(T * 3.4), 4.);
    vec3 c = mix(vec3(.16, .04, .22), vec3(.02, .01, .06), smoothstep(.1, .75, p.y)) + vec3(.9, .15, .4) * .5 * exp(-abs(p.y - .2) * 7.);
    // Les gradins du haut : des téléphones allumés.
    vec2 g = p * vec2(34., 40.) + vec2(0., p.x * p.x * 14.), n = floor(g); float h = hash(n);
    c += mix(vec3(1., .75, .5), vec3(.6, .8, 1.), step(.5, fract(h * 7.))) * step(.62, h) * smoothstep(.3, .05, length(fract(g) - .5)) * (.25 + .75 * pow(.5 + .5 * sin(T * (1. + 3. * h) + h * 40.), 3.)) * smoothstep(.1, .2, p.y) * smoothstep(.62, .45, p.y) * .8;
    // L'écran géant : PDC, puis 180.
    vec2 q = (p - vec2(0., .45)) * vec2(1., 1. + .1 * p.x * p.x); float box = max(abs(q.x) - .2, abs(q.y) - .085), say = step(.5, fract(T / 5.));
    vec2 uv = vec2(mix(430., 150., say) + q.x * 720., 938. - q.y * 720.) / 1024.; float ink = texture2D(A, uv, -.7).a * step(box, -.004);
    vec3 led = mix(vec3(.5, .02, .1), vec3(.16, .03, .3), say) * (.7 + .6 * (.5 + q.y * 5.)) + ink * mix(vec3(1., .96, .9), vec3(1., .8, .2), say) * (.9 + .3 * beat);
    c = mix(c, led, smoothstep(.003, 0., box)) + mix(vec3(1., .2, .35), vec3(.6, .35, 1.), say) * (.0022 / (abs(box) + .004) * .6 + .22 * exp(-max(box, 0.) * 9.) * step(0., box));
    // Les projecteurs balaient la salle.
    for (float i = 0.; i < 7.; i++) {
      vec2 o = vec2((i - 3.) * .27, .72), b = rot(.5 * sin(T * .6 + i * 1.9) - (i - 3.) * .1) * (p - o); float dn = max(-b.y, 0.), m = mod(i, 3.);
      vec3 k = m < .5 ? vec3(1., .2, .4) : m < 1.5 ? vec3(.3, .5, 1.) : vec3(1., .85, .6);
      c += k * (smoothstep(.02 + dn * .13, 0., abs(b.x)) * .55 + smoothstep(.006 + dn * .035, 0., abs(b.x)) * .35) * exp(-dn * 1.7);
    }
    // Le public, du fond vers la scène : il saute, il lève les bras, il brandit ses pancartes.
    for (float r = 0.; r < 6.; r++) {
      float s = .13 + .034 * r + .006 * r * r, u = p.x / (s * .56) + r * .5 + 40., near = r / 5., y0 = .15 - .085 * r - .016 * r * r - .06 * step(.5, r);
      c = mix(c, mix(vec3(.17, .03, .13), vec3(.03, .01, .05), near), smoothstep(y0 + s * .3, y0 - s * .1, p.y));
      for (float e = 0.; e < 2.; e++) {
        float k = floor(u) + abs(e - mod(floor(u), 2.));
        float a = hash(k * 1.7 + r * 13.), w = T * (4.2 + 1.4 * a) + a * 20., who = floor(mod(k * 5. + r * 3., 14.));
        vec2 v = vec2((u - k) * .56, (p.y - y0) / (s * 1.205) - .07 * abs(sin(w)) * (.4 + a)); float in_ = step(abs(v.x), .5 - 1.5 * px / s);
        float held = step(mod(k + r * 3., 7.), .5) * step(.5, r) * step(r, 4.5); vec2 d = rot(.13 * sin(w * .5)) * (v * vec2(1., 1.205) - vec2(0., .88));
        vec4 t = texture2D(A, vec2((mod(who, 7.) + .5 + v.x) * 146., (floor(who / 7.) + 2. * step(0., sin(w)) + 1. - clamp(v.y, .006, .994)) * 176.) / 1024., -.4) * in_ * step(v.y, .99) * smoothstep(-.14, .1, v.y);
        vec3 lit = t.rgb * mix(1.25, .62, near) * (.85 + .5 * sin(p.x * 5. + T * 1.3 + r) * vec3(.9, .5, 1.)) + vec3(.55, .12, .35) * t.a * .42 * (1. - near);
        c = c * (1. - t.a) + lit;
        float card = max(abs(d.x) - .31, abs(d.y) - .2);
        if (held > .5) { vec4 z = texture2D(A, vec2((mod(floor(k / 7.) * 3. + r * 2., 7.) + .5) * 146. + d.x * 214., 754. - d.y * 214.) / 1024., -.5); c = mix(c, z.rgb * (.85 - .2 * near) + vec3(.1, .0, .05) * (1. - near), smoothstep(.01, -.01, card) * z.a * in_); }
        float f = step(.965, hash(k + floor(T * 2. + a * 5.) * 3. + r)) * (1. - fract(T * 2. + a * 5.)); c += vec3(.9, .95, 1.) * f * flare(vec2(v.x - .2, v.y - .3), .26);
      }
      // Le bandeau lumineux devant le premier rang du fond.
      if (r < .5) { float y = (p.y - .125 + .05 * p.x * p.x) / .045; float bar = smoothstep(1.02, .98, abs(y)); vec2 m = vec2(fract(p.x * 1.15 + T * .09), (838. - clamp(y, -.95, .95) * 30.) / 1024.); float l = texture2D(A, m, -1.5).a * step(.004, m.x) * step(m.x, .996);
        c = mix(c, vec3(.3, .01, .07) + l * vec3(1., .86, .5) * 1.15, bar) + vec3(1., .2, .3) * .1 * exp(-abs(abs(y) - 1.) * 5.); }
    }
    // Les gerbes d'étincelles, de chaque côté de la scène.
    for (float i = -1.; i < 2.; i += 2.) {
      vec2 b = p - vec2(.43 * i, -.5); float up = b.y / (.75 * (.75 + .25 * sin(T * 1.1 + i))), x = b.x / (.014 + .13 * max(up, 0.));
      float on = step(0., up) * smoothstep(1., .2, up) * smoothstep(1., .1, abs(x)), sp = pow(noise(vec2(x * 7. + i * 9., b.y * 16. - T * 11.)), 4.) * 2.6 + .35 * smoothstep(.5, 0., abs(x)) * smoothstep(.6, 0., up);
      c += mix(vec3(1., .95, .75), vec3(1., .5, .12), clamp(up * 1.3, 0., 1.)) * on * sp * 1.9 + vec3(1., .6, .25) * .02 / (dot(b, b) * 9. + .06) ;
    }
    for (float i = 0.; i < 2.; i++) { vec2 b = p * (5. + i * 3.); b += vec2(sin(T + b.y * .6) * .3, T * (.9 + .3 * i)); vec2 o = floor(b), e = hash2(o + i * 11.), f = rot(e.x * 6. + T * (1. + e.y * 2.)) * (fract(b) - .5); c = mix(c, mix(vec3(1., .82, .35), vec3(1., .25, .35), step(.5, e.x)), step(.78, e.y) * step(abs(f.x), .09) * step(abs(f.y), .02 + .045 * abs(sin(T * 3. + e.x * 9.)))); }
    return c;`,

  // Un œil énorme qui te suit, et qui cligne.
  dragon: `
    float bl = smoothstep(.93, 1., sin(T * .55)); vec2 q = rot(.1) * (p - vec2(.02, .09)); float op = .36 * (1. - bl * .97); float lid = op * pow(max(1. - pow(abs(q.x) / .66, 2.), 0.), .8), e = abs(q.y) - lid * (q.y > 0. ? 1. : .8); vec4 v = shards(p * 6.5 + vec2(0., .25 * sin(T * .4)), 2.); float n = .5 + .5 * v.z; vec3 sc = mix(vec3(.05, .1, .07), vec3(.16, .36, .2), smoothstep(.0, .22, v.w) * n); sc += vec3(.5, .9, .5) * .2 * smoothstep(.25, .0, length(v.xy - vec2(-.12, -.16))); sc *= .35 + 1.1 * exp(-max(e, 0.) * 2.6) * .8; sc = mix(sc, vec3(1., .35, .05), smoothstep(.07, 0., v.w) * .5 * exp(-max(e, 0.) * 6.) * (.7 + .3 * sin(T * 1.7))); vec2 look = vec2(.05 * sin(T * .7) + .03 * sin(T * 1.9), .02 * cos(T * .9)), i = q - look; float r = length(i), a = atan(i.y, i.x); float f = fbm(vec2(cos(a), sin(a)) * 7. + vec2(r * 3. - T * .15, r * 5.)), fib = pow(.5 + .5 * sin(a * 46. + f * 7.), 2.); vec3 ir = mix(vec3(1., .9, .3), vec3(.95, .25, .02), smoothstep(.04, .36, r + .1 * f)); ir = mix(ir, vec3(.35, .03, .0), smoothstep(.3, .46, r)); ir *= .7 + .5 * fib + .3 * f; ir += vec3(1., .6, .1) * .4 * exp(-r * 6.); float s = abs(i.x) - (.035 + .02 * sin(T * .9)) * sqrt(max(1. - pow(i.y / .34, 2.), 0.)) * 1.3; ir = mix(vec3(.01, .0, .0), ir, smoothstep(-.004, .012, s)); ir += vec3(1., .95, .85) * smoothstep(.055, .03, length(i - vec2(-.13, .13))) * .95; ir *= .35 + .65 * smoothstep(0., .1, -e); vec3 c = mix(ir, sc, smoothstep(-.004, .006, e)); c = mix(c, vec3(.01, .02, .015), smoothstep(.022, .0, abs(e - .012)) * .9); return c + vec3(1., .5, .12) * (embers(p, 7., .16, 3.) + embers(p + .4, 11., .12, 8.)) * 1.3;`,

  // Une planète à anneaux, au-dessus de montagnes inconnues.
  titan: `
    vec3 c = mix(vec3(.16, .07, .28), vec3(.015, .015, .06), smoothstep(-.4, .7, p.y)) + vec3(.35, .12, .5) * pow(fbm(p * 2.2 + 3.), 2.) * .9; c += vec3(.9, .92, 1.) * (twinkle(p, 11., .12) + step(.986, hash(floor(p * 80.))) * .55); vec2 q = p - vec2(.06, .17); float r = length(q), R0 = .43; vec2 u = rot(-.34) * q; vec2 e = vec2(u.x, u.y * 4.4 - .0); float re = length(e); float rg = smoothstep(.5, .54, re) * smoothstep(.98, .93, re) * (.45 + .55 * noise(vec2(re * 46., 1.))) * (1. - .8 * smoothstep(.02, .0, abs(re - .77) - .012)); vec3 rc = mix(vec3(1., .82, .55), vec3(.85, .5, .7), smoothstep(.5, 1., re)) * (.8 + .4 * hash(floor(vec2(atan(e.y, e.x) * 90. + T * .8, re * 50.)))); float z = sqrt(max(R0 * R0 - r * r, 0.)) / R0; float lat = u.y / R0 * 7. + .9 * fbm(vec2(u.x * 5. / (z + .5) + T * .1, u.y * 14.)); vec3 pl = mix(vec3(.95, .6, .36), vec3(.62, .22, .3), .5 + .5 * sin(lat * 2.)); pl = mix(pl, vec3(1., .85, .62), smoothstep(.6, 1., sin(lat * 3.3 + 1.)) * .6); float sun = clamp(dot(vec3(q / R0, z), normalize(vec3(-.65, .5, .5))), 0., 1.); float ish = 1. - .55 * smoothstep(.5, .56, length(vec2(u.x, (u.y + .07) * 4.4))) * smoothstep(1., .94, length(vec2(u.x, (u.y + .07) * 4.4))) * step(0., u.y + .05); c = mix(c, rc, rg * .9 * step(0., u.y)); c = mix(c, pl * (sun * 1.25 + .04) * ish, smoothstep(R0 + .003, R0 - .003, r)); c += vec3(1., .6, .4) * .35 * smoothstep(.09, 0., abs(r - R0)) * smoothstep(-.2, .5, dot(q / r, vec2(-.8, .6))); c = mix(c, rc, rg * .95 * step(u.y, 0.)); vec2 m = p - vec2(-.4, .4); c = mix(c, vec3(.75, .8, .95) * (.15 + smoothstep(-.06, .07, dot(m, vec2(-.8, .6)))), smoothstep(.062, .058, length(m))); for (float k = 0.; k < 2.; k++) { float x = p.x * (1.2 + k * .6) + 3.1 * k + .25, h = peaks(x), d = h * .5 - .5 - .13 * k - p.y, lit = sunny(x, d); c = mix(c, mix(mix(vec3(.2, .09, .25), vec3(.72, .36, .46), lit), vec3(.05, .02, .09), smoothstep(0., .22, d) * .7 + .25 * k), smoothstep(-.003, .003, d)); }
    return c;`,

  // La croûte craque sur la lave.
  volcan: `
    vec2 q=p*3.2+vec2(0,-T*.05); q+=.25*(vec2(fbm(q*1.3),fbm(q*1.3+7.))-.5); vec4 v=shards(q,1.+T*.06); float e=v.w; float n=fbm(q*3.); vec3 rock=mix(vec3(.07,.03,.035),vec3(.2,.09,.08),n+v.y*.5); float heat=.6+.4*sin(T*1.3+v.z*6.); vec3 c=rock*(.7+.6*smoothstep(0.,.3,e)); c=mix(c,vec3(1.,.25,.02),smoothstep(.13,.02,e)*heat); c=mix(c,vec3(1.,.85,.35),smoothstep(.055,.0,e)*heat); c+=vec3(1.,.28,.03)*exp(-e*8.)*.45*heat; return c+vec3(1.,.6,.2)*(embers(p,7.,.2,1.)+embers(p+.3,11.,.15,4.))*1.6;`,

  // Des voiles verts au-dessus des sommets, la nuit.
  aurore: `
    vec3 c = mix(vec3(.02, .09, .15), vec3(.01, .015, .07), smoothstep(-.3, .7, p.y)) + vec3(.8, .9, 1.) * (twinkle(p, 12., .1) + step(.988, hash(floor(p * 90.))) * .5); for (float k = 0.; k < 3.; k++) {
    float x = p.x + k * .7, b = .02 + .1 * k + .16 * sin(x * 2.2 + T * .22 + k * 2.) + .07 * sin(x * 5.3 - T * .31 + k), e = p.y - b; float ray = .45 + .55 * fbm(vec2(x * 11. + sin(T * .2 + k) * 1.5, T * .35 + k * 4.)), s = smoothstep(-.02, .035, e) * exp(-max(e, 0.) * (3.2 + k)) * ray; c += mix(vec3(.1, 1., .5), mix(vec3(.1, .7, 1.), vec3(.85, .2, 1.), k / 2.), smoothstep(.02, .42, e)) * s * (1.25 - .25 * k);
    }
    for (float k = 0.; k < 2.; k++) { float x = p.x * (1.1 + k * .5) + k * 1.9 + .1, h = peaks(x), d = h * .62 - .36 - k * .2 - p.y, lit = sunny(x, d); c = mix(c, mix(mix(vec3(.08, .26, .32), vec3(.2, .62, .56), lit), vec3(.01, .05, .08), smoothstep(.0, .2, d + .07 * noise(vec2(x * 24., p.y * 9.))) * .75 + k * .2), smoothstep(-.004, .004, d)); }
    return c;`,

  // Les éclairs, et la pluie.
  orage: `
    float n = fbm(p * 2.2 + vec2(T * .12, 0.) + fbm(p * 3. - T * .08)), m = fbm(p * 4. - vec2(T * .2, 1.) + n * 2.); vec3 c = mix(vec3(.03, .04, .1), vec3(.34, .4, .62), n * n * 1.3 + m * .3 - .05); for (float k = 0.; k < 2.; k++) {
    float e = T * .42 + k * .5, b = floor(e), on = pow(1. - fract(e), 2.2) * (.72 + .28 * sin(T * 50.)), s = (hash(b + k * 5.) - .5) * 1.3; float x = p.x - s + (fbm(vec2(p.y * 3., b)) - .5) * .8 + (noise(vec2(p.y * 18., b)) - .5) * .1, y = p.x - s - .25 - p.y * .5 + (fbm(vec2(p.y * 5., b + 9.)) - .5) * .5; c += vec3(.75, .85, 1.) * on * ((.011 / (abs(x) + .004)) * smoothstep(-.7, -.2, p.y + .3 * hash(b)) + (.004 / (abs(y) + .004)) * smoothstep(.3, .0, abs(p.y - .05))) + vec3(.4, .45, .8) * on * m * .9;
    }
    vec2 r = rot(.16) * p * vec2(75., 2.2); r.y += T * 6.; return c + vec3(.6, .7, .9) * .22 * step(.9, hash(floor(r.x) + floor(r.y + hash(floor(r.x)) * 5.) * .1)) * smoothstep(.5, .2, abs(fract(r.x) - .5));`,

  // Il tourne, et il t’attend.
  portail: `
    float r=length(p),a=atan(p.y,p.x); float s=a+4./(r+.25)-T*1.4; float n=fbm(vec2(cos(s),sin(s))*2.2+r*3.)+.3*fbm(vec2(cos(s*1.),sin(s*1.))*6.); float ed=.58+.05*noise(vec2(a*3.,T*1.5))+.03*sin(a*7.+T*3.); float in_=smoothstep(ed,ed-.04,r); vec3 c=mix(vec3(.05,.02,.12),vec3(.12,.05,.2),fbm(p*3.)); vec3 g=mix(vec3(.02,.3,.12),vec3(.45,1.,.25),smoothstep(.3,.9,n)); g=mix(g,vec3(.92,1.,.7),smoothstep(.85,1.15,n)); c=mix(c,g,in_); c+=vec3(.5,1.,.3)*(.016/(abs(r-ed)+.012)); return c+vec3(.6,1.,.4)*(embers(p,7.,.12,2.)+twinkle(p,7.,.2));`,

  // La nuit, sous la pluie : les fenêtres s’allument, les voitures volent.
  ville: `
    vec3 c = mix(vec3(.5, .06, .42), vec3(.03, .02, .12), smoothstep(-.3, .75, p.y)) + vec3(1., .2, .6) * .3 * exp(-length(p - vec2(.05, .0)) * 2.4); float mo = length(p - vec2(-.26, .34)); c = mix(c, vec3(1., .82, .9), smoothstep(.1, .095, mo)) + vec3(1., .4, .8) * .12 * exp(-mo * 5.); for (float k = 0.; k < 4.; k++) {
    float x = p.x * (5.4 - k * 1.05) + k * 9.3 + T * .03 * (k + 1.), n = floor(x), h = hash(n + k * 21.), y = .42 - k * .19 - .46 * h * (1. - .12 * k) + .03 * step(.8, h), d = y - p.y; vec3 b = mix(vec3(.3, .07, .36), vec3(.025, .015, .07), k / 3.); vec2 g = vec2(fract(x) * (5. + floor(h * 3.)), p.y * (30. - k * 5.)), i = floor(g), f = fract(g); float on = step(.62, hash(i + n * 3. + k * 7.)) * step(.18, f.x) * step(f.x, .8) * step(.25, f.y) * step(f.y, .8) * (.7 + .3 * step(.06, hash(i + floor(T * .7)))); vec3 lit = mix(vec3(1., .75, .35), mix(vec3(.15, .95, 1.), vec3(1., .2, .7), step(.5, hash(n + 4.))), step(.45, hash(n + k))); b += lit * on * (.5 + .16 * k) * smoothstep(0., .03, d); float sg = step(.6, h) * step(abs(fract(x) - .5), .1) * smoothstep(.02, .03, d) * smoothstep(.3, .29, d); b = mix(b, lit * (.7 + .3 * sin(T * 5. * h + n)), sg * step(.3, fract(p.y * 22.))); b = mix(b, vec3(.02), step(.94, fract(x))); c = mix(c, b, smoothstep(-.002, .002, d));
    }
    for (float k = 0.; k < 3.; k++) { float y = .3 - k * .15, v = (hash(k) > .5 ? 1. : -1.) * (.24 + .1 * k), x = fract(p.x * .5 + T * v * .5 + k * .37) - .5; float s = v > 0. ? x : -x; c += mix(vec3(1., .2, .3), vec3(.6, .95, 1.), step(1.5, k)) * smoothstep(.006, 0., abs(p.y - y)) * smoothstep(-.0, .12, s + .12) * step(s, 0.) * 1.3; }
    vec2 r = rot(.09) * p * vec2(70., 3.); r.y += T * 6.; return c + vec3(.7, .6, 1.) * .13 * step(.86, hash(floor(r.x) + floor(r.y + hash(floor(r.x)) * 7.) * .13)) * smoothstep(.5, .2, abs(fract(r.x) - .5));`,

  // Le soleil de 1984, et la route qui défile.
  route: `
    vec2 q=p+vec2(0,.02); vec3 c=mix(vec3(.16,.02,.3),vec3(.02,.01,.1),smoothstep(0.,.9,q.y)); float hz=-.08; float d=length(q-vec2(0,.16)); float bars=step(.0,sin((q.y-.02)*70.)+ (q.y-.02)*9.); vec3 sun=mix(vec3(1.,.12,.5),vec3(1.,.82,.2),smoothstep(-.15,.5,q.y)); c=mix(c,sun,smoothstep(.43,.42,d)*max(bars,step(.25,q.y))); c+=sun*.35*exp(-max(d-.42,0.)*7.); c+=twinkle(p,11.,.12)*step(.1,q.y); if(q.y<hz){float z=.12/(hz-q.y); vec2 g=vec2(q.x*z*6.,z*3.+T*1.6); vec2 l=abs(fract(g)-.5); float w=.02+.03*z; float line=max(smoothstep(.5-w*2.-.02,.5,l.x),smoothstep(.5-w*3.-.02,.5,l.y)); c=mix(vec3(.07,.0,.16),vec3(1.,.15,.75),line*exp(-z*.14)); c+=vec3(1.,.2,.6)*.5*exp((q.y-hz)*14.);}return c;`,

  // L’estampe : le soleil rouge, le mont, les vagues.
  fuji: `
    float g = fbm(p * vec2(3., 22.)) * .06; vec3 c = mix(vec3(.96, .9, .78), vec3(.93, .8, .62), smoothstep(.5, -.5, p.y)) - g; float d = length(p - vec2(.0, .1)); c = mix(c, mix(vec3(.86, .1, .12), vec3(.95, .26, .16), smoothstep(-.3, .4, p.y)) - g, smoothstep(.402, .396, d)); for (float k = 0.; k < 3.; k++) { float y = .3 - .17 * k, x = p.x - T * .012 * (1. + k) + k * .9, l = abs(fract(x * .62) - .5) * 1.6; float e = abs(p.y - y - .012 * sin(x * 9.)) - .02 * smoothstep(.42, .2, l); c = mix(c, vec3(.98, .94, .86), smoothstep(.004, -.004, e) * step(l, .42)); }
    float m = .12 - pow(abs(p.x + .22), .78) * .74 + .012 * noise(vec2(p.x * 30., 1.)), e = m - p.y, cap = .14 + .09 * abs(fract(p.x * 9.) - .5) * 2.; c = mix(c, mix(vec3(.97, .95, .92), vec3(.13, .2, .36) + .1 * fbm(vec2(p.x * 20., p.y * 3.)), smoothstep(cap, cap + .012, .12 - p.y)), smoothstep(-.003, .003, e)); for (float k = 0.; k < 3.; k++) { float x = p.x * (4. - k * .7) + T * (.16 + .1 * k) + k * 2., y = -.33 - .12 * k + .055 * abs(sin(x)) * (1. + k * .4), d2 = y - p.y; vec3 w = mix(vec3(.2, .42, .6), vec3(.07, .16, .34), k / 2.); c = mix(c, mix(vec3(.96, .93, .86), w, smoothstep(.006, .014, d2)), smoothstep(-.003, .003, d2)); c = mix(c, vec3(.9, .9, .86), smoothstep(.006, .0, abs(d2 - .045)) * .5); }
    for (float i = 0.; i < 2.; i++) { vec2 b = p * (3.6 + i * 2.) + vec2(T * .32, T * .26 + sin(T * .8 + i) * .2); vec2 n = floor(b), h = hash2(n + i * 9.), f = rot(h.x * 6. + T * .7) * (fract(b) - .3 - .4 * h); f.x *= 1.9; c = mix(c, vec3(.86, .12, .14), step(.66, h.y) * smoothstep(.1, .07, length(f))); }
    return c;`,

  // Le soleil se lève sur la mer de nuages.
  nuages: `
    vec3 c = mix(vec3(1., .62, .34), vec3(.28, .3, .66), smoothstep(-.05, .8, p.y)); float d = length(p - vec2(.02, .1)); c = mix(c, vec3(1., .95, .78), smoothstep(.31, .3, d)) + vec3(1., .6, .3) * .5 * exp(-max(d - .3, 0.) * 4.); for (float k = 0.; k < 2.; k++) { float x = p.x + k * 1.27 - .5, h = .22 - abs(x + .35 * (k - .5)) * (1.05 + .4 * k) + .07 * fbm(vec2(p.x * 9., k * 5.)) - .1 * k; c = mix(c, mix(vec3(.36, .22, .42), vec3(.9, .5, .42), smoothstep(.2, -.3, p.y)), smoothstep(-.004, .004, h - p.y)); }
    for (float k = 0.; k < 5.; k++) {
    vec2 q = vec2(p.x * (1.5 - k * .12) + T * (.02 + .014 * k) + k * 3.1, p.y * 2.6 + k * .62); float h = -.02 + .34 * (fbm(q * vec2(1.6, .0) + k) - .5) + .13 * (fbm(q * 3.) - .5) - k * .15, e = h - p.y; vec3 w = mix(mix(vec3(1., .86, .74), vec3(.86, .5, .56), k / 5.), vec3(.5, .3, .5), smoothstep(.0, .26, e)); c = mix(c, w, smoothstep(-.012, .03, e));
    }
    return c;`,

  // La lumière de la surface, et les bulles.
  abysses: `
    vec3 c=mix(vec3(.0,.05,.16),vec3(.02,.42,.62),smoothstep(-.8,.7,p.y)); float a=atan(p.x,1.2-p.y); float r=.5+.5*sin(a*22.+T*.5)*sin(a*13.-T*.35); c+=vec3(.2,.7,.8)*r*r*smoothstep(-.7,.8,p.y)*.5; vec2 q=p*4.; float k=0.; for(float i=0.; i<3.; i++){q+=vec2(sin(q.y*1.3+T*.6+i),cos(q.x*1.2-T*.5+i*2.)); k+=1./abs(sin(q.x+i)+cos(q.y))*.035;}c+=vec3(.4,1.,.95)*min(k,.9)*.55; for(float i=0.; i<3.; i++){vec2 b=p*(5.+i*3.); b.y-=T*(.5+.2*i); vec2 id=floor(b),h=hash2(id+i*9.); float d=length(fract(b)-.3-.4*h); float R0=.08+.16*h.x; c+=vec3(.7,1.,1.)*step(.6,h.y)*(smoothstep(.03,.0,abs(d-R0))*.8+smoothstep(.06,0.,length(fract(b)-.3-.4*h-vec2(-.05,.05)))*.7);}return c;`,

  // La case de BD.
  boum: `
    float a=atan(p.x,p.y),r=length(p); float sp=.5+.5*cos(a*13.); float R1=.52+.2*pow(sp,1.5)+.05*hash(floor((a+PI)*13./TAU+.5))+.02*sin(T*5.); vec2 q=rot(.6)*p*17.; float dt=length(fract(q)-.5)-.12-.32*smoothstep(.3,1.1,r); vec3 c=mix(vec3(.06,.42,.95),vec3(.02,.2,.62),smoothstep(.04,-.04,dt)); float ray=step(0.,sin(a*16.+T*.3)); c=mix(c,c*1.25,ray*.5); c=mix(c,vec3(.03),smoothstep(.035,.02,r-R1)); c=mix(c,vec3(1.,.2,.14),smoothstep(.01,-.005,r-R1)); c=mix(c,vec3(.03),smoothstep(.015,0.,r-R1*.76)); c=mix(c,vec3(1.,.82,.1),smoothstep(.01,-.005,r-R1*.73)); vec2 k=rot(.6)*p*24.; c=mix(c,vec3(1.,.55,.05),step(r,R1*.7)*smoothstep(.05,-.05,length(fract(k)-.5)-.4*smoothstep(.1,.55,r))); return c;`,

  // Une branche en fleurs, et les pétales au vent.
  sakura: `
    vec3 c = mix(vec3(1., .7, .72), vec3(.45, .3, .62), smoothstep(-.4, .75, p.y)); float m = length(p - vec2(.24, .28)); c = mix(c, vec3(1., .94, .88), smoothstep(.17, .165, m)) + vec3(1., .85, .8) * .28 * exp(-max(m - .16, 0.) * 5.); for (float k = 0.; k < 3.; k++) { float y = -.12 - .16 * k + .22 * (fbm(vec2(p.x * (2. + k) + k * 7., k)) - .4); c = mix(c, mix(vec3(.82, .48, .64), vec3(.34, .15, .38), k / 2.), smoothstep(-.005, .01, y - p.y)); }
    vec2 b0 = p - vec2(-.62, .52); float br = abs(b0.y + .32 * b0.x + .05 * sin(b0.x * 9.)) - .026 * (1.1 - b0.x); c = mix(c, vec3(.24, .1, .16), smoothstep(.004, -.004, br) * step(b0.x, .8)); for (float i = 0.; i < 26.; i++) { float x = hash(i * 3.1) * .85; vec2 q = b0 - vec2(x, -.32 * x - .05 * sin(x * 9.) + (hash(i + 9.) - .5) * .17); q = rot(i + .12 * sin(T + i)) * q; float a = atan(q.y, q.x), d = length(q) - (.03 + .014 * hash(i)) * (.72 + .28 * abs(cos(a * 2.5))); c = mix(c, mix(vec3(1., .62, .76), vec3(1., .9, .94), hash(i + 4.)), smoothstep(.004, -.004, d)); c = mix(c, vec3(.9, .25, .45), smoothstep(.009, .006, length(q))); }
    for (float i = 0.; i < 3.; i++) { vec2 b = p * (4. + i * 1.7) + vec2(T * (.35 + .1 * i) + sin(T + i) * .2, T * (.45 + .1 * i)); vec2 n = floor(b), h = hash2(n + i * 13.), f = rot(h.x * 6. + T * (h.y + .4)) * (fract(b) - .3 - .4 * h); f.y *= 1.7 + .8 * sin(T * 2. + h.x * 9.); c = mix(c, mix(vec3(1., .72, .82), vec3(1., .93, .95), h.y), step(.5, h.y) * smoothstep(.13, .1, length(f))); }
    return c;`,

  // Il pleut des signes.
  code: `
    vec2 g=p*vec2(13.,13.); float col=floor(g.x); float s=.9+2.2*hash(col*3.1); float y=g.y+T*s+hash(col)*40.; float row=floor(y); float head=fract((g.y+T*s*1.)/17.+hash(col+4.)); vec2 f=fract(vec2(g.x,y)); vec2 px=floor((f-.14)/.72*vec2(4.,5.)); float on=step(.45,hash(px+vec2(col,row)*7.+floor(T*2.*hash(col+row))))*step(.14,f.x)*step(f.x,.86)*step(.14,f.y)*step(f.y,.86); float tr=pow(1.-head,2.5); vec3 c=vec3(0.,.05,.025)+vec3(.1,1.,.45)*on*tr; c+=vec3(.75,1.,.85)*on*smoothstep(.07,0.,head); return c+vec3(0.,.25,.11)*exp(-length(p)*2.);`,

  // La neige tombe sur les sommets.
  alpes: `
    vec3 c = mix(vec3(1., .78, .6), vec3(.2, .48, .86), smoothstep(-.2, .7, p.y)) + vec3(1., .8, .5) * .5 * exp(-length(p - vec2(-.42, .25)) * 3.4); for (float k = 0.; k < 4.; k++) {
    float x = p.x * (1.15 + k * .3) + k * 2.63 + .32 + T * .005 * (k + 1.), h = peaks(x), y = h * (.95 - k * .13) - .16 - k * .25, d = y - p.y; float lit = sunny(x, d), edge = .17 + .12 * h - k * .03 + .09 * (noise(vec2(x * 30., p.y * 7.)) - .5) + .05 * lit; vec3 rock = mix(vec3(.2, .27, .46), vec3(.46, .46, .6), lit), snow = mix(vec3(.55, .69, .95), vec3(1., .97, .94), lit); vec3 m = mix(snow, rock * (.8 + .3 * noise(vec2(x * 40., p.y * 30.))), smoothstep(edge, edge + .02, d)); m = mix(m, vec3(.98, .8, .72), .5 - .16 * k); m = mix(m, vec3(.8, .84, 1.), smoothstep(.1, .5, d) * .45); c = mix(c, m, smoothstep(-.003, .003, d));
    }
    for (float i = 0.; i < 3.; i++) { vec2 b = p * (5. + i * 3.); b += vec2(sin(T * .4 + b.y * .5) * .4 + T * .2, T * (.55 + .15 * i)); vec2 n = floor(b), h = hash2(n + i * 7.); c += vec3(1) * step(.5, h.y) * smoothstep(.08, .02, length(fract(b) - .25 - .5 * h)) * .7; }
    return c;`,

  // La roche rouge, couche par couche.
  canyon: `
    vec3 c = mix(vec3(1., .74, .42), vec3(.2, .56, .78), smoothstep(-.15, .75, p.y)); float d = length(p - vec2(.3, .36)); c = mix(c, vec3(1., .97, .82), smoothstep(.13, .12, d)) + vec3(1., .8, .5) * .35 * exp(-d * 4.); for (float k = 0.; k < 3.; k++) {
    float x = p.x * (1.15 + k * .35) + k * 2.77 + T * .008 * (k + 1.), n = floor(x), f = fract(x), w = .22 + .22 * hash(n + k * 3.), h = .42 - .5 * hash(n * 3. + k + 1.) * .6 - k * .2; float side = abs(f - .5) + .02 * noise(vec2(p.y * 24., n)), top = h - .05 * noise(vec2(x * 9., k)), y = mix(-.28 - k * .14 - .05 * noise(vec2(x * 3., k)), top, smoothstep(w + .09 * smoothstep(top, -.5, p.y), w - .01 + .09 * smoothstep(top, -.5, p.y), side)); float yy = p.y + .012 * sin(x * 7.), band = noise(vec2(yy * 26. + k * 6., 1.)) * .65 + .35 * noise(vec2(yy * 70., x * 2.)); vec3 r = mix(vec3(1., .56, .28), vec3(.5, .14, .11), smoothstep(.2, .85, band + k * .1)); r = mix(r, vec3(1., .78, .5), step(.86, noise(vec2(yy * 34. + k * 3., 9.))) * .5); r *= .72 + .5 * smoothstep(.42, .72, f); c = mix(c, mix(r, vec3(1., .7, .45), .36 - .18 * k), smoothstep(-.004, .004, y - p.y));
    }
    return c + vec3(1., .8, .5) * .12 * fbm(vec2(p.x * 3. - T * .25, p.y * 6.)) * smoothstep(.2, -.5, p.y);`,

  // La brume entre les sapins, et les lucioles.
  foret: `
    vec3 c = mix(vec3(.1, .3, .26), vec3(.55, .82, .58), smoothstep(-.6, .6, p.y)) + vec3(.8, .9, .5) * .4 * exp(-length(p - vec2(.1, .35)) * 2.6); for (float k = 0.; k < 4.; k++) {
    float x = p.x * (3.4 - k * .55) + k * 7.1, n = floor(x), h = hash(n + k * 11.), f = abs(fract(x) - .5 + .06 * sin(p.y * 2. + n)); vec3 t = mix(vec3(.3, .55, .44), vec3(.015, .07, .06), k / 3.); float open = k < 2. ? 1. : step(.3, abs((n + .5 - k * 7.1) / (3.4 - k * .55))); float w = (.06 + .1 * h) * (1. + .25 * smoothstep(-.2, -.7, p.y)); c = mix(c, t, smoothstep(w + .015, w - .005, f) * step(.25, h) * open); float y = .0, j = 0.; for (float i = 0.; i < 3.; i++) { float q = p.y * 3.2 + i * .33 + h * 2. + k; float br = fract(q); j = max(j, smoothstep(.02, 0., f - (1. - br) * (.34 + .1 * h)) * step(.5, h) * smoothstep(-.35, .1, p.y + k * .06)); }
    c = mix(c, t, j * open * (.5 + .16 * k)); c = mix(c, vec3(.5, .78, .58), (.26 - .07 * k) * smoothstep(.1, -.6, p.y + .2 * fbm(vec2(p.x * 2. + T * .06 * (k + 1.), k))));
    }
    float ray = smoothstep(.45, .9, sin((p.x * 1. + p.y * .62) * 11. + sin(T * .25)) * .5 + .5); c += vec3(.9, 1., .6) * ray * .16 * smoothstep(-.5, .6, p.y); for (float i = 0.; i < 2.; i++) { vec2 b = p * (4. + i * 3.); vec2 n = floor(b), h = hash2(n + i * 5.); vec2 o = .2 * vec2(sin(T * (.5 + h.x) + h.y * 9.), cos(T * (.6 + h.y) + h.x * 9.)); c += vec3(1., .95, .4) * step(.5, h.x) * (.014 / (dot(fract(b) - .5 - o, fract(b) - .5 - o) + .006)) * .22 * (.5 + .5 * sin(T * 2. * (h.y + .4) + h.x * 20.)); }
    return c;`,

  // Le soleil se couche derrière le palmier.
  ile: `
    float hz = -.06; vec3 c = mix(vec3(1., .5, .36), vec3(.2, .3, .66), smoothstep(hz, .8, p.y)); float d = length(p - vec2(-.1, .1)); c = mix(c, mix(vec3(1., .55, .25), vec3(1., .93, .6), smoothstep(-.1, .36, p.y)), smoothstep(.25, .245, d)) + vec3(1., .5, .2) * .4 * exp(-max(d - .24, 0.) * 5.); for (float k = 0.; k < 3.; k++) { float e = p.y - .3 - .12 * k + .03 * fbm(vec2(p.x * 5. - T * .05, k)); c += vec3(1., .5, .4) * .25 * smoothstep(.03, 0., abs(e)) * fbm(vec2(p.x * 2.4 - T * .04 + k * 3., k)); }
    if (p.y < hz) { float z = hz - p.y, w = sin(p.x * 8. / (z + .25) + T) * .5 + sin(42. * log(z + .04) + T * 2.2 + sin(p.x * 14.) * .8); c = mix(vec3(.98, .46, .36), vec3(.05, .24, .44), smoothstep(0., .45, z)); c += vec3(1., .8, .45) * smoothstep(.35, 1.1, w) * (.2 + exp(-abs(p.x + .1) * (7. - 7. * z)) * .9); }
    float land = -.03 + .09 * exp(-pow((p.x - .42) * 3.4, 2.)) - .05; c = mix(c, vec3(.1, .07, .15), smoothstep(-.003, .003, land - p.y) * step(-.09 - .02, p.y) * step(.06, p.x)); for (float k = 0.; k < 2.; k++) { vec2 o = vec2(.34 + .17 * k, .2 + .13 * k), q = p - o; float b = .14 * pow(clamp((o.y - p.y) / .34, 0., 1.5), 1.6) * (k * 2. - 1.) * -.5, t = abs(q.x - b) - .009; vec3 ink = vec3(.1, .07, .15); c = mix(c, ink, smoothstep(.003, -.003, t) * step(q.y, 0.) * step(-.34, q.y + k * -.1)); for (float i = 0.; i < 7.; i++) { float a = -.55 + i * .7 + .07 * sin(T * 1.2 + i + k); vec2 f = rot(a) * q; float l = .21, y = f.y + 1.9 * f.x * f.x * sign(cos(a) + .001); c = mix(c, ink, step(0., f.x) * step(f.x, l) * smoothstep(.004, -.004, abs(y) - .026 * sin(PI * clamp(f.x / l, 0., 1.)) * (.8 + .2 * sin(f.x * 170.)))); } }
    return c;`,

  // Un jeu d’avant, avec sa pièce.
  pixel: `
    vec2 q=floor(p*44.)/44.; vec3 c=mix(vec3(.36,.78,1.),vec3(.18,.4,.95),smoothstep(-.3,.8,q.y)); c=mix(c,vec3(1.,.9,.3),step(length(q-vec2(-.34,.36)),.13)); for(float i=0.; i<3.; i++){vec2 b=vec2(q.x*1.6+T*.1*(1.+i*.5)+i*3.,(q.y-.18*i-.02)*5.); b=floor(b*9.)/9.; float id=floor(b.x); vec2 f=vec2(fract(b.x)-.5,b.y); float w=.22+.12*hash(id+i); c=mix(c,vec3(1),step(.4,hash(id+i*7.))*step(abs(f.x),w)*step(abs(f.y),.3-.25*step(w*.6,abs(f.x))));}
    for(float k=0.; k<3.; k++){float x=q.x+T*.05*(k+1.); float h=-.34-.1*k+.11*sin(x*(5.-k)+k*2.)+.04*sin(x*13.); h=floor(h*44.)/44.; if(q.y<h)c=mix(mix(vec3(.3,.78,.45),vec3(.12,.5,.3),k/2.),vec3(.6,.95,.4),step(h-.03,q.y));}
    vec2 g=vec2(fract(q.x*2.2+T*.35)-.5,q.y+.12-.03*floor(2.*fract(T*.7+floor(q.x*2.2+T*.35)*.5))); float w=abs(cos(T*3.))*.05+.012; c=mix(c,vec3(1.,.75,.1),step(abs(g.x)/2.2,w)*step(abs(g.y),.05)); return c;`,

  // Le bois du bar, sous la guirlande.
  taverne: `
    vec2 w = vec2(p.x * 2.6, p.y); float pl = floor(w.x), g = fbm(vec2(w.x * 7. + pl * 9., p.y * 1.1)); vec3 c = mix(vec3(.13, .055, .025), vec3(.42, .2, .08), g) * (.6 + .4 * smoothstep(0., .03, abs(fract(w.x) - .5) * -1. + .5)) * (.8 + .3 * hash(pl)); for (float i = 0.; i < 3.; i++) { float s = p.x * 1.1 + i * .37 + .5, y = .52 - i * .11 - .07 * sin(PI * fract(s)); c = mix(c, vec3(.06, .03, .02), smoothstep(.006, .003, abs(p.y - y))); float x = (fract(s * 5.) - .5) / 5.5, n = floor(s * 5.); float yy = .52 - i * .11 - .07 * sin(PI * fract((n + .5) / 5.)) - .028; float d = length(vec2(x, p.y - yy)); vec3 k = mix(vec3(1., .72, .3), mix(vec3(1., .3, .2), vec3(.3, .9, .5), step(.5, hash(n + i))), step(.45, hash(n * 3. + i))); float on = .75 + .25 * sin(T * (1. + hash(n)) * 1.6 + n * 2.); c += k * on * (smoothstep(.019, .014, d) + .0035 / (d * d + .004) * .5); }
    for (float i = 0.; i < 2.; i++) { vec2 b = p * (2.3 + i) + vec2(sin(T * .2 + i) * .2, -T * .05); vec2 n = floor(b), h = hash2(n + i * 5.); float d = length(fract(b) - .3 - .4 * h), R0 = .12 + .12 * h.x; c += vec3(1., .6, .22) * step(.5, h.y) * (smoothstep(R0, R0 - .04, d) * .13 + smoothstep(.02, 0., abs(d - R0)) * .12); }
    return c + vec3(1., .55, .2) * .28 * exp(-length(p - vec2(0., .1)) * 2.2);`,
};
