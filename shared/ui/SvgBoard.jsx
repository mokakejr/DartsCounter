import { useRef, useState } from 'react';
import { BULL, RADII, SECTORS, hitLabel, sectorAt, sectorPath, sectorMidAngle } from './board.js';
import { Calavera, MUERTOS, Marigolds, PetalBurst, SectorMotif } from './MuertosDecor.jsx';
import { FrozenBull, HIVER, Icicles, SnowCap, Snowfall } from './WinterDecor.jsx';
import { seasonalTheme } from './season.js';
import './SvgBoard.css';

const DARK = '#1b1b1f';
const LIGHT = '#e8e0cf';
const RED = '#c81e2d';
const GREEN = '#1f7a4d';
const CLASSIC = { rim: '#0d0d10', dark: DARK, light: LIGHT, ring: i => (i % 2 === 0 ? RED : GREEN) };

function polar(angleDeg, r) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [r * Math.cos(rad), r * Math.sin(rad)];
}

/**
 * Le Dart-Wheel (Epic 4): cible SVG two-tap.
 * Tap 1 = secteur (hitbox pleine part, du bull au bord du double — pas de
 * visée fine au doigt) → le secteur s'illumine et un menu contextuel
 * apparaît sous le doigt. Tap 2 = Simple / Double / Triple (ou 25/50 sur le
 * bull). MISS = tap sur la couronne extérieure.
 *
 * props:
 *  - onHit({value, ring}) : fléchette validée
 *  - highlightTarget      : numéro (ou 25) mis en surbrillance rouge fluo,
 *                           le reste assombri (flow Shanghai, Epic 4.3) ;
 *                           ou plusieurs numéros à la fois (Killer)
 *  - labels               : { numéro: texte } écrit dans la zone allumée
 *  - highlightRing        : 'D' ou 'T' = n'allume que les doubles / triples,
 *                           du numéro visé ou de toute la cible sans numéro
 *  - hints                : numéros conseillés, cerclés de vert (vue
 *                           tablette uniquement, cf. SvgBoard.css)
 *  - interactive          : false = cible purement visuelle
 *  - darts                : [{value, ring}] fléchettes du tour, plantées en
 *                           marqueurs visuels
 *  - spinning             : roulette du tirage en cours (Mexicain) — pas de
 *                           transition, cible non cliquable
 *  - landed               : la roulette vient de se poser — « pop » du
 *                           secteur tiré + onde de choc
 *  - onlyRing             : 'D' ou 'T' = seule cette zone compte ; 'S' = elles se valent
 *                           toutes. Toucher un numéro la marque tout de suite, sans menu
 *  - onPick(value)        : on choisit des numéros au lieu de lancer
 *  - feedback             : { pick, small, big } — son et vibrations de l'appli
 *  - children             : des formes SVG posées sur la cible, dans son repère
 *  - theme                : 'muertos' = habillage Día de los Muertos
 *                           (Mexicain), 'hiver' = neige et glace, null =
 *                           cible classique. Par défaut : celui de la saison
 */
export default function SvgBoard({
  onHit, highlightTarget = null, highlightRing = null, labels = {}, hints = [], interactive = true, darts = [],
  spinning = false, landed = false, theme = seasonalTheme(), feedback, onlyRing = null, onPick, children,
}) {
  const muertos = theme === 'muertos';
  const hiver = theme === 'hiver';
  const colors = muertos ? MUERTOS : hiver ? HIVER : CLASSIC;
  const canTap = interactive && !spinning;
  const wrapRef = useRef(null);
  // { sector, x, y } — x/y en % du conteneur pour positionner l'overlay.
  const [picking, setPicking] = useState(null);

  function tapPoint(e) {
    const rect = wrapRef.current.getBoundingClientRect();
    // Clamp horizontal + bascule sous le doigt en haut de cible, sinon le
    // menu contextuel déborde de l'écran sur les segments du bord (19/20/1).
    const x = Math.min(80, Math.max(20, ((e.clientX - rect.left) / rect.width) * 100));
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    return { x, y, below: y < 25 };
  }

  function tapSector(e, value) {
    if (!canTap) return;
    if (onPick) { onPick(value); return; }
    if (onlyRing) { send({ value, ring: value !== BULL ? onlyRing : onlyRing === 'D' ? 'DBULL' : 'BULL' }); return; }
    feedback?.pick();
    setPicking({ sector: value, ...tapPoint(e) });
  }

  /** La couronne : un raté, ou le numéro écrit là quand on choisit. */
  function tapRim(e) {
    if (!canTap) return;
    if (onPick) {
      const rect = wrapRef.current.getBoundingClientRect();
      onPick(sectorAt(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2));
      return;
    }
    setPicking(null);
    feedback?.small();
    onHit?.({ value: 0, ring: 'MISS' });
  }

  function confirm(ring) {
    const hit = picking.sector === BULL
      ? { value: BULL, ring }
      : { value: picking.sector, ring };
    setPicking(null);
    send(hit);
  }

  function send(hit) {
    if (hit.ring === 'T' || hit.ring === 'DBULL') feedback?.big();
    else feedback?.small();
    onHit?.(hit);
  }

  const targets = highlightTarget === null ? [] : [highlightTarget].flat();
  const isTarget = value => targets.includes(value);
  const dimmed = value => highlightRing !== null || (targets.length > 0 && !isTarget(value));
  // Un numéro éteint reste touchable quand on choisit, ou quand sa seule zone compte.
  const live = value => onPick || (onlyRing && !(onlyRing === 'T' && value === BULL) && (targets.length === 0 || isTarget(value)));
  const lit = (targets.length ? targets : [null]).flatMap(value => zoneShapes(value, highlightRing));

  return (
    <div
      className={`svgboard${spinning ? ' svgboard--spinning' : ''}${landed ? ' svgboard--landed' : ''}${Array.isArray(highlightTarget) ? ' svgboard--multi' : ''}${theme ? ` svgboard--${theme}` : ''}`}
      ref={wrapRef}
    >
      {hiver && <Snowfall />}
      {/* Un peu de marge en hiver : la neige et les glaçons dépassent du disque. */}
      <svg viewBox={hiver ? '-115 -115 230 230' : '-110 -110 220 220'} className="svgboard__svg">
        {muertos && <Marigolds />}
        {hiver && <Icicles />}

        {/* Couronne MISS */}
        <circle
          r={RADII.rim}
          fill={colors.rim}
          onPointerDown={tapRim}
        />

        {SECTORS.map((value, i) => {
          const dark = i % 2 === 0;
          const cls =
            `svgboard__sector` +
            (dimmed(value) ? ' svgboard__sector--dim' : '') +
            (isTarget(value) ? ' svgboard__sector--target' : '') +
            (live(value) ? ' svgboard__sector--live' : '') +
            (hints.includes(value) ? ' svgboard__sector--hint' : '');
          const ringFill = colors.ring(i);
          const singleFill = dark ? colors.dark : colors.light;
          return (
            <g key={value} className={cls} onPointerDown={e => tapSector(e, value)}>
              <path d={sectorPath(i, RADII.outerBull, RADII.tripleInner)} fill={singleFill} />
              <path d={sectorPath(i, RADII.tripleInner, RADII.tripleOuter)} fill={ringFill} />
              <path d={sectorPath(i, RADII.tripleOuter, RADII.doubleInner)} fill={singleFill} />
              <path d={sectorPath(i, RADII.doubleInner, RADII.doubleOuter)} fill={ringFill} />
              {muertos && <SectorMotif index={i} />}
              {/* Celui de la cible est redessiné en grand par-dessus la lueur. */}
              {!isTarget(value) && <SectorNumber index={i} />}
            </g>
          );
        })}

        {hiver && <SnowCap />}

        {/* Bull */}
        <g
          className={
            'svgboard__sector svgboard__bull' +
            (dimmed(BULL) ? ' svgboard__sector--dim' : '') +
            (live(BULL) ? ' svgboard__sector--live' : '') +
            (isTarget(BULL) ? ' svgboard__sector--target' : '')
          }
          onPointerDown={e => tapSector(e, BULL)}
        >
          {muertos ? <Calavera /> : hiver ? <FrozenBull /> : (
            <>
              <circle r={RADII.outerBull} fill={GREEN} />
              <circle r={RADII.innerBull} fill={RED} />
            </>
          )}
        </g>

        {hints.map(value => zoneShapes(value).map(shape => (
          <Shape key={value} shape={shape} className="svgboard__hint" />
        )))}
        {/* Anneau seul : ses cases sont repeintes à pleine couleur par-dessus
            la cible assombrie. */}
        {highlightRing && lit.map(shape => (
          <Shape key={shape.key} shape={shape} fill={shape.i == null ? RED : colors.ring(shape.i)} pointerEvents="none" />
        ))}
        {lit.length > 0 && <Glow shapes={lit} />}
        {SECTORS.map((value, i) => isTarget(value) && (
          <g key={value} className="svgboard__target-num">
            <SectorNumber index={i} />
            {labels[value] && <SectorLabel index={i} text={labels[value]} />}
          </g>
        ))}
        {children}
        {picking && <Glow shapes={zoneShapes(picking.sector)} picked />}

        {/* Onde de choc à l'arrivée de la roulette (remontée à chaque tirage) */}
        {landed && <circle className="svgboard__shock" r={RADII.outerBull} />}
        {landed && muertos && <PetalBurst target={highlightTarget} />}

        {/* Fléchettes plantées ce tour */}
        {darts.map((d, i) => d.ring !== 'MISS' && (
          <DartMarker key={i} hit={d} />
        ))}
      </svg>

      {picking && (
        <div
          className={`svgboard__picker${picking.below ? ' svgboard__picker--below' : ''}`}
          style={{ left: `${picking.x}%`, top: `${picking.y}%` }}
        >
          {picking.sector === BULL ? (
            <>
              <button className="svgboard__pick" onPointerDown={() => confirm('BULL')}>25</button>
              <button className="svgboard__pick svgboard__pick--t" onPointerDown={() => confirm('DBULL')}>50</button>
            </>
          ) : (
            <>
              <button className="svgboard__pick" onPointerDown={() => confirm('S')}>
                {picking.sector}
              </button>
              <button className="svgboard__pick svgboard__pick--d" onPointerDown={() => confirm('D')}>
                D{picking.sector}
              </button>
              <button className="svgboard__pick svgboard__pick--t" onPointerDown={() => confirm('T')}>
                T{picking.sector}
              </button>
            </>
          )}
          <button className="svgboard__pick svgboard__pick--x" onPointerDown={() => setPicking(null)}>✕</button>
        </div>
      )}
    </div>
  );
}

// Tracés de la zone à allumer : un secteur entier, le bull, ou un anneau.
function zoneShapes(value, ring = null) {
  if (value === null && ring === null) return [];
  if (value === BULL) return [{ key: 'bull', r: ring ? RADII.innerBull : RADII.outerBull }];
  const [r0, r1] = ring === 'D' ? [RADII.doubleInner, RADII.doubleOuter]
    : ring === 'T' ? [RADII.tripleInner, RADII.tripleOuter]
      : [RADII.outerBull, RADII.doubleOuter];
  return SECTORS
    .map((v, i) => ({ key: v, i, v, d: sectorPath(i, r0, r1) }))
    .filter(s => value === null || s.v === value);
}

function Shape({ shape, ...props }) {
  return shape.d ? <path d={shape.d} {...props} /> : <circle r={shape.r} {...props} />;
}

// Lueur de la zone allumée, faite de vrais tracés superposés : Safari
// (iPhone, iPad) ignore `filter` sur les éléments internes d'un SVG, une
// lueur en drop-shadow y est donc invisible.
function Glow({ shapes, picked = false }) {
  return (
    <g className={`svgboard__glow${picked ? ' svgboard__glow--picked' : ''}`}>
      {['far', 'near', 'fill', 'edge'].map(layer => shapes.map(shape => (
        <Shape key={`${layer}-${shape.key}`} shape={shape} className={`svgboard__glow-${layer}`} />
      )))}
    </g>
  );
}

function SectorNumber({ index }) {
  const [x, y] = polar(sectorMidAngle(index), 104);
  return (
    <text x={x} y={y} className="svgboard__num" textAnchor="middle" dominantBaseline="central">
      {SECTORS[index]}
    </text>
  );
}

// Texte couché dans le secteur, toujours lisible de gauche à droite.
function SectorLabel({ index, text }) {
  const angle = sectorMidAngle(index);
  const flip = angle > 180;
  return (
    <text
      x={flip ? -57 : 57}
      transform={`rotate(${angle + (flip ? 90 : -90)})`}
      className="svgboard__label"
      textAnchor="middle"
      dominantBaseline="central"
      // Un long pseudo se resserre dans son secteur au lieu d'être coupé.
      {...(text.length > 11 && { textLength: 62, lengthAdjust: 'spacingAndGlyphs' })}
    >
      {text}
    </text>
  );
}

// Fléchette virtuelle plantée dans le segment (Epic 4.4).
function DartMarker({ hit }) {
  const i = SECTORS.indexOf(hit.value);
  let r;
  if (hit.ring === 'DBULL') r = 0;
  else if (hit.ring === 'BULL') r = (RADII.innerBull + RADII.outerBull) / 2;
  else if (hit.ring === 'T') r = (RADII.tripleInner + RADII.tripleOuter) / 2;
  else if (hit.ring === 'D') r = (RADII.doubleInner + RADII.doubleOuter) / 2;
  else r = (RADII.outerBull + RADII.tripleInner) / 2;
  const [x, y] = hit.value === BULL || i === -1 ? [0, r] : polar(sectorMidAngle(i), r);
  return (
    <g className="svgboard__dart" transform={`translate(${x} ${y})`}>
      <circle r="3.4" fill="#ffd23c" stroke="#0d0d10" strokeWidth="1" />
    </g>
  );
}

export { hitLabel };
