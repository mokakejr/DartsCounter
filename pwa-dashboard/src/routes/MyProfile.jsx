import { Suspense, useState } from 'react';
import { page } from '../lib/fresh.js';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { FIGHTERS, LOOKS, POSES, fighterOf, parseFighter } from '../../../shared/ui/fighters.js';
import Decor from '../../../shared/ui/Decor.jsx';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { updateProfile, uploadImage } from '../api/players.js';
import FighterColors from '../components/FighterColors.jsx';
import { Decors, Victories } from '../components/Rewards.jsx';
import { censorName } from '../lib/censor.js';
import { isReducedAnimations, setReducedAnimations } from '../lib/performanceMode.js';
import { useAuth } from '../lib/useAuth.jsx';
import { chosen, fighterColor, playerPath, usePlayers } from '../lib/usePlayers.jsx';
import LiveFighter from '../ui/LiveFighter.jsx';
import { STYLES, styleColors } from '../ui/fighterColors.js';
import { fighterImage } from '../ui/fighters.js';
import './MyProfile.css';

// L'aperçu en 3D est lourd : il arrive après la page.
const FlightEditor = page(() => import('../components/FlightEditor.jsx'));

const MAX_NAME = 12; // même limite que le serveur
// Les couleurs des jeux, en clair : le serveur garde un code hexadécimal.
const COLORS = ['#32D4BD', '#FF9F1C', '#B14BFF', '#FF2E88', '#5CC3F0', '#D6F95A', '#FF2D3F', '#80E992', '#5CA5F7', '#EDE4CF'];
const TABS = ['Perso', 'Look', 'Couleurs', 'Pose', 'Fond', 'Effet', 'Nom'];
const hexOf = token => getComputedStyle(document.documentElement).getPropertyValue(token.slice(4, -1)).trim().toUpperCase();

/** Des persos à toucher : le choisi s'allume et porte la coche. */
const Cast = ({ name, options, worn, onPick, big, names }) => (
  <div className={`me__cast${big ? ' me__cast--big' : ''}`} role="radiogroup" aria-label={name}>
    {options.map((fighter, i) => (
      <button key={i} type="button" role="radio" aria-checked={fighter === worn} aria-label={names?.[i] ?? `${name} ${i + 1}`} onClick={() => onPick(fighter)}>
        <img alt="" src={fighterImage(fighter)} />{names?.[i] && <b><Fit>{names[i]}</Fit></b>}{fighter === worn && <CricketMark marks={3} />}
      </button>
    ))}
  </div>
);

function Form({ player }) {
  const { token, updatePlayer, logout } = useAuth();
  const { refresh } = usePlayers();
  const [name, setName] = useState(player.name);
  const [shown, setShown] = useState(player.display_name ?? '');
  const [fighter, setFighter] = useState(player.fighter);
  const [color, setColor] = useState(player.accent_color);
  const [decor, setDecor] = useState(player.decor);
  const [victory, setVictory] = useState(player.victory);
  const [tab, setTab] = useState(useLocation().state?.tab ?? 'Perso');
  const [state, setState] = useState('idle'); // idle | saving | saved | <erreur>
  const [photo, setPhoto] = useState('idle'); // idle | sending | failed
  const [calm, setCalm] = useState(isReducedAnimations);
  const picked = chosen(color)?.toUpperCase();
  const mine = chosen(player.accent_color)?.toUpperCase(); // une couleur d'avant, hors de la liste
  const colors = (mine && !COLORS.includes(mine) ? [mine, ...COLORS] : COLORS).filter(c => c === picked || c !== hexOf(fighterColor(fighter)));
  const worn = parseFighter(fighter);
  const change = setter => value => { setter(value); setState('idle'); };

  async function apply(action) {
    const updated = await action();
    updatePlayer(updated);
    refresh();
    return updated;
  }
  async function save(e) {
    e.preventDefault();
    setState('saving');
    try {
      await apply(() => updateProfile(token, { name: name.trim(), display_name: shown.trim() || null, fighter, accent_color: color, decor, victory }));
      setState('saved');
    } catch (err) {
      setState(err.status === 409 ? 'Ce nom est déjà pris.' : err.status === 403 ? 'Tu ne l’as pas encore gagné.' : 'Ça n’a pas été enregistré. Réessaie.');
    }
  }
  async function send(file) {
    if (!file) return;
    setPhoto('sending');
    try { await apply(() => uploadImage(token, 'avatar', file)); setPhoto('idle'); } catch { setPhoto('failed'); }
  }

  return (
    <main className="page me" style={{ '--seat': picked ?? fighterColor(fighter) }}>
      <form onSubmit={save}>
        <section className="me__hero"><Decor id={decor} /><LiveFighter fighter={fighter} /><h1><Fit>{censorName(shown.trim() || name || player.name)}</Fit></h1></section>
        <div className="me__edit">
          <div className="me__tabs" role="tablist" aria-label="Ce que je change">
            {TABS.map(t => <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}
          </div>
          <div className="me__panel" role="tabpanel" aria-label={tab}>
            {tab === 'Perso' && <Cast name="Perso" options={FIGHTERS.map(id => (id === worn.id ? fighter : id))} worn={fighter} onPick={change(setFighter)} />}
            {tab === 'Look' && <Cast name="Look" names={[...LOOKS.map(look => `Look ${look}`), ...STYLES.map(s => s.name)]} worn={fighter} onPick={change(setFighter)}
              options={[...LOOKS.map(look => fighterOf({ ...worn, look, colors: [] })), ...STYLES.map(s => fighterOf({ ...worn, look: 1, colors: styleColors(s, worn.id) }))]} />}
            {tab === 'Couleurs' && <FighterColors key={worn.id} fighter={fighter} onPick={change(setFighter)} />}
            {tab === 'Pose' && <Cast big name="Pose" options={POSES.map(pose => fighterOf({ ...worn, pose }))} worn={fighter} onPick={change(setFighter)} />}
            {tab === 'Fond' && <Decors name={player.name} fighter={fighter} decor={decor} onDecor={change(setDecor)} />}
            {tab === 'Fond' && <h2>La couleur</h2>}
            {tab === 'Fond' && (
              <div className="me__colors" role="radiogroup" aria-label="Couleur">
                <button type="button" role="radio" aria-checked={!picked} aria-label="Celle du perso" style={{ background: fighterColor(fighter) }} onClick={() => change(setColor)(null)}>{!picked && <Check />}</button>
                {colors.map((c, i) => <button key={c} type="button" role="radio" aria-checked={c === picked} aria-label={`Couleur ${i + 1}`} style={{ background: c }} onClick={() => change(setColor)(c)}>{c === picked && <Check />}</button>)}
              </div>
            )}
            {tab === 'Effet' && <Victories name={player.name} color={picked} victory={victory} onVictory={change(setVictory)} />}
            {tab === 'Nom' && (
              <>
                <label className="field"><span>Pseudo</span><input value={shown} maxLength={Math.max(MAX_NAME, player.display_name?.length ?? 0)} placeholder={player.name} onChange={e => change(setShown)(e.target.value)} /><small>C’est lui qu’on voit partout.</small></label>
                <label className="field"><span>Nom de connexion</span><input value={name} maxLength={Math.max(MAX_NAME, player.name.length)} autoComplete="username" onChange={e => change(setName)(e.target.value)} /></label>
              </>
            )}
          </div>
          {!['idle', 'saving', 'saved'].includes(state) && <p className="fail">{state}</p>}
          <button className="go me__save" disabled={state === 'saving' || !name.trim()}>{state === 'saving' ? 'Enregistrement' : state === 'saved' ? 'Enregistré' : 'Enregistrer'}</button>
        </div>
      </form>

      <section className="me__more">
        <div className="me__photo">
          {player.avatar_url && <img alt="" src={player.avatar_url} />}
          <div><h2>Ma photo</h2><p>{photo === 'failed' ? 'L’image n’est pas passée. Réessaie.' : 'On la voit en bas de ta page.'}</p></div>
          <label className="go go--small go--calm">{photo === 'sending' ? 'Envoi' : player.avatar_url ? 'Changer' : 'Ajouter'}<input type="file" accept="image/*" hidden onChange={e => send(e.target.files[0])} /></label>
        </div>
        <button type="button" className="me__calm" role="switch" aria-checked={calm} onClick={() => { setReducedAnimations(!calm); setCalm(!calm); }}>
          <div><h2>Moins d’animations</h2><p>Pour un téléphone lent, ou si ça te gêne.</p></div><CricketMark marks={calm ? 3 : 0} />
        </button>
        <div className="me__flight"><h2>Ma fléchette</h2><p>Mets ton image sur l’ailette. On la voit en bas de ta page.</p>
          <Suspense fallback={null}><FlightEditor currentImageUrl={player.flight_image_url} currentCropA={player.flight_crop_a} currentCropB={player.flight_crop_b} currentMode={player.flight_mode}
            onUpload={file => apply(() => uploadImage(token, 'flight', file))}
            onSave={({ flightCropA, flightCropB, flightMode }) => apply(() => updateProfile(token, { flight_crop_a: flightCropA, flight_crop_b: flightCropB, flight_mode: flightMode }))} /></Suspense>
        </div>
        <Link className="go go--calm" to={playerPath(player.name)}>Voir ma page</Link>
        <button type="button" className="go go--calm" onClick={logout}>Déconnexion</button>
      </section>
    </main>
  );
}
const Check = () => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M 28 52 L 44 67 L 73 34" /></svg>;

export default function MyProfile() {
  const { player, ready } = useAuth();
  if (!ready) return null;
  if (!player) return <Navigate to="/login?next=/profile" replace />;
  return <Form player={player} />;
}
