import { useState } from 'react';
import { Link } from 'react-router-dom';
import Fit from '../../../shared/ui/Fit.jsx';
import * as api from '../api/leagues.js';
import { playerPath, usePlayers } from '../lib/usePlayers.jsx';
import Head from '../ui/Head.jsx';
import Picks from '../ui/Picks.jsx';
import Sheet from '../ui/Sheet.jsx';

export const PRIVACY = [
  ['PRIVATE_CODE', 'Sur invitation', 'Il faut le code.'],
  ['APPLICATION', 'Sur demande', 'Tout le monde la voit, tu acceptes ou non.'],
  ['PUBLIC', 'Ouverte', 'Tout le monde la voit et y entre.'],
];
const REFUSED = { 403: 'Tu n’as pas le droit de faire ça.', 404: 'Ce code n’existe pas.' };
export const explain = error => REFUSED[error.status] ?? 'Ça n’a pas marché. Réessaie.';

/** Lance une action et garde son erreur : [erreur, occupé, lancer]. */
export function useAction() {
  const [state, setState] = useState({ error: null, busy: false });
  const run = async action => {
    setState({ error: null, busy: true });
    try { await action(); setState({ error: null, busy: false }); return true; }
    catch (e) { setState({ error: explain(e), busy: false }); return false; }
  };
  return [state.error, state.busy, run];
}

/** Nom, devise et accès : pour créer une ligue ou la changer. */
export function LeagueForm({ league, onSave, onClose }) {
  const [name, setName] = useState(league?.name ?? '');
  const [motto, setMotto] = useState(league?.motto ?? '');
  const [privacy, setPrivacy] = useState(league?.privacy_level ?? 'PRIVATE_CODE');
  const [error, busy, run] = useAction();
  const title = league ? 'Nom et devise' : 'Nouvelle ligue';
  const save = async e => {
    e.preventDefault();
    if (await run(() => onSave({ name: name.trim(), motto: motto.trim(), privacy_level: privacy }))) onClose();
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <h2>{title}</h2>
      <form onSubmit={save} style={{ display: 'grid', gap: 8 }}>
        <label className="field"><span>Nom</span><input value={name} maxLength={40} placeholder="La ligue du bureau" onChange={e => setName(e.target.value)} /></label>
        <label className="field"><span>Devise</span><input value={motto} maxLength={80} placeholder="Facultative" onChange={e => setMotto(e.target.value)} /></label>
        <Picks label="Qui peut entrer" options={PRIVACY} value={privacy} onChange={setPrivacy} />
        {error && <p className="fail">{error}</p>}
        <button className="go" disabled={busy || !name.trim()}>{league ? 'Enregistrer' : 'Créer'}</button>
      </form>
    </Sheet>
  );
}

/** Un membre : sa page, son rôle, son départ. */
export function MemberSheet({ member, isOwner, canRemove, onRole, onRemove, onClose }) {
  const { of } = usePlayers();
  const [sure, setSure] = useState(false);
  const [error, busy, run] = useAction();
  const { label } = of(member.name);
  const act = async action => { if (await run(action)) onClose(); };
  return (
    <Sheet title={label} onClose={onClose}>
      <h2 className="sheet__who"><Head name={member.name} size={64} /><Fit>{label}</Fit></h2>
      <Link to={playerPath(member.name)} className="go go--calm">Sa page</Link>
      {isOwner && member.role !== 'owner' && <button type="button" className="go go--calm" disabled={busy} onClick={() => act(() => onRole(member.role === 'admin' ? 'member' : 'admin'))}>{member.role === 'admin' ? 'Retirer les droits' : 'Nommer admin'}</button>}
      {canRemove && <button type="button" className="go go--danger" disabled={busy} onClick={() => (sure ? act(onRemove) : setSure(true))}>{sure ? 'Oui, retirer' : 'Retirer de la ligue'}</button>}
      {sure && <p className="sheet__text">Ses parties et son Elo sont gardés. Tu pourras le reprendre.</p>}
      {error && <p className="fail">{error}</p>}
    </Sheet>
  );
}

/** Ajouter quelqu'un qui a déjà joué, ou reprendre un ancien. */
export function AddSheet({ candidates, former, onAdd, onClose }) {
  const { of } = usePlayers();
  const [query, setQuery] = useState('');
  const [error, busy, run] = useAction();
  const wanted = query.trim().toLowerCase();
  const shown = [...former, ...candidates].filter(n => `${n} ${of(n).label}`.toLowerCase().includes(wanted));
  return (
    <Sheet title="Ajouter un joueur" onClose={onClose}>
      <h2>Ajouter un joueur</h2>
      <label className="field"><input type="search" value={query} placeholder="Chercher" aria-label="Chercher un joueur" onChange={e => setQuery(e.target.value)} /></label>
      {error && <p className="fail">{error}</p>}
      {shown.map(name => (
        <button key={name} type="button" className="menu__row" disabled={busy} onClick={() => run(() => onAdd(name))}>
          <Head name={name} size={48} /><b><Fit>{of(name).label}</Fit>{former.includes(name) && <small>parti de la ligue</small>}</b>
        </button>
      ))}
      {shown.length === 0 && <p className="sheet__text">{wanted ? 'Personne à ce nom. Un nouveau joueur s’ajoute depuis le compteur.' : 'Tout le monde est déjà dans la ligue.'}</p>}
    </Sheet>
  );
}

/** Où la ligue annonce ses parties. */
export function NewsSheet({ league, token, onSave, onClose }) {
  const [url, setUrl] = useState(league.webhook_url ?? '');
  const [call, setCall] = useState(league.call_url ?? '');
  const [saved, setSaved] = useState(null);
  const [error, busy, run] = useAction();
  const links = { webhook_url: url.trim() || null, call_url: call.trim() || null };
  const roomDirty = links.webhook_url !== (league.webhook_url ?? null);
  const dirty = roomDirty || links.call_url !== (league.call_url ?? null);
  const wrong = link => !!link && !link.startsWith('https://');
  return (
    <Sheet title="Annonces et Meet" onClose={onClose}>
      <h2>Annonces et Meet</h2>
      <p className="sheet__text">Un message par jour entre 9 h et 18 h 30, le reste dans son fil, et le récap du vendredi à 16 h. Uniquement les parties entre membres de la ligue.</p>
      <label className="field"><span>Adresse du salon</span>
        <input type="url" value={url} maxLength={500} placeholder="https://chat.googleapis.com/v1/spaces/…" onChange={e => { setUrl(e.target.value); setSaved(null); }} />
        <small>{wrong(links.webhook_url) ? 'L’adresse doit commencer par https://' : 'Un webhook Google Chat ou Discord. Vide : pas d’annonce.'}</small></label>
      <label className="field"><span>Lien du Meet</span>
        <input type="url" value={call} maxLength={500} placeholder="https://meet.google.com/…" onChange={e => { setCall(e.target.value); setSaved(null); }} />
        <small>{wrong(links.call_url) ? 'Le lien doit commencer par https://' : 'Toujours le même. Pour une partie à distance, le bouton Meet s’affiche dans la salle d’attente, pendant le jeu et dans le salon.'}</small></label>
      {error && <p className="fail">{error}</p>}{saved && <p className="done">{saved}</p>}
      <button type="button" className="go" disabled={busy || !dirty || wrong(links.webhook_url) || wrong(links.call_url)} onClick={async () => { if (await run(() => onSave(links))) setSaved('C’est enregistré.'); }}>Enregistrer</button>
      <button type="button" className="go go--calm" disabled={busy || !league.webhook_url || roomDirty} onClick={async () => { if (await run(() => api.testLeagueWebhook(token, league.id))) setSaved('Message envoyé. Regarde le salon.'); }}>Envoyer un essai</button>
    </Sheet>
  );
}
