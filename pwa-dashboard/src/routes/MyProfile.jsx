import { Suspense, lazy, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { FIGHTERS } from '../../../shared/ui/fighters.js';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { updateProfile, uploadImage } from '../api/players.js';
import { censorName } from '../lib/censor.js';
import { isReducedAnimations, setReducedAnimations } from '../lib/performanceMode.js';
import { useAuth } from '../lib/useAuth.jsx';
import { chosen, fighterColor, playerPath, usePlayers } from '../lib/usePlayers.jsx';
import { fighterImage } from '../ui/fighters.js';
import './MyProfile.css';

// L'aperçu en 3D est lourd : il arrive après la page.
const FlightEditor = lazy(() => import('../components/FlightEditor.jsx'));

const MAX_NAME = 12; // même limite que le serveur
// Les couleurs des jeux, en clair : le serveur garde un code hexadécimal.
const COLORS = ['#32D4BD', '#FF9F1C', '#B14BFF', '#FF2E88', '#5CC3F0', '#D6F95A', '#FF2D3F', '#80E992', '#5CA5F7', '#EDE4CF'];
const hexOf = token => getComputedStyle(document.documentElement).getPropertyValue(token.slice(4, -1)).trim().toUpperCase();

function Form({ player }) {
  const { token, updatePlayer, logout } = useAuth();
  const { refresh } = usePlayers();
  const [name, setName] = useState(player.name);
  const [shown, setShown] = useState(player.display_name ?? '');
  const [fighter, setFighter] = useState(player.fighter);
  const [color, setColor] = useState(player.accent_color);
  const [state, setState] = useState('idle'); // idle | saving | saved | <erreur>
  const [photo, setPhoto] = useState('idle'); // idle | sending | failed
  const [calm, setCalm] = useState(isReducedAnimations);
  const picked = chosen(color)?.toUpperCase();
  const mine = chosen(player.accent_color)?.toUpperCase(); // une couleur d'avant, hors de la liste
  const colors = (mine && !COLORS.includes(mine) ? [mine, ...COLORS] : COLORS).filter(c => c === picked || c !== hexOf(fighterColor(fighter)));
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
      await apply(() => updateProfile(token, { name: name.trim(), display_name: shown.trim() || null, fighter, accent_color: color }));
      setState('saved');
    } catch (err) {
      setState(err.status === 409 ? 'Ce nom est déjà pris.' : 'Ça n’a pas été enregistré. Réessaie.');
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
        <section className="me__hero"><img alt="" src={fighterImage(fighter)} /><h1><Fit>{censorName(shown.trim() || name || player.name)}</Fit></h1></section>
        <div className="me__edit">
          <h2>Ma couleur</h2>
          <div className="me__colors" role="radiogroup" aria-label="Ma couleur">
            <button type="button" role="radio" aria-checked={!picked} aria-label="Celle du perso" style={{ background: fighterColor(fighter) }} onClick={() => change(setColor)(null)}>{!picked && <Check />}</button>
            {colors.map((c, i) => <button key={c} type="button" role="radio" aria-checked={c === picked} aria-label={`Couleur ${i + 1}`} style={{ background: c }} onClick={() => change(setColor)(c)}>{c === picked && <Check />}</button>)}
          </div>
          <h2>Mon perso</h2>
          <div className="me__cast" role="radiogroup" aria-label="Mon perso">
            {FIGHTERS.map((id, i) => <button key={id} type="button" role="radio" aria-checked={id === fighter} aria-label={`Perso ${i + 1}`} onClick={() => change(setFighter)(id)}><img alt="" src={fighterImage(id)} />{id === fighter && <CricketMark marks={3} />}</button>)}
          </div>
          <h2>Mon nom</h2>
          <label className="field"><span>Pseudo</span><input value={shown} maxLength={Math.max(MAX_NAME, player.display_name?.length ?? 0)} placeholder={player.name} onChange={e => change(setShown)(e.target.value)} /><small>C’est lui qu’on voit partout.</small></label>
          <label className="field"><span>Nom de connexion</span><input value={name} maxLength={Math.max(MAX_NAME, player.name.length)} autoComplete="username" onChange={e => change(setName)(e.target.value)} /></label>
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
