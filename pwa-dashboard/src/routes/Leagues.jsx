import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import Fit from '../../../shared/ui/Fit.jsx';
import { PapelPicado } from '../../../shared/ui/MuertosDecor.jsx';
import * as api from '../api/leagues.js';
import ConfirmModal from '../components/ConfirmModal.jsx';
import { AddSheet, LeagueForm, MemberSheet, NewsSheet, PRIVACY, explain, useAction } from '../components/LeagueSheets.jsx';
import TeamPhoto from '../components/TeamPhoto.jsx';
import { plural } from '../lib/format.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/useAuth.jsx';
import { useLeague } from '../lib/useLeague.jsx';
import { usePlayers } from '../lib/usePlayers.jsx';
import Head from '../ui/Head.jsx';
import { Title } from '../ui/bricks.jsx';
import { duelImage } from '../ui/fighters.js';
import Welcome from './Welcome.jsx';
import './Leagues.css';

const CopyIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="12" height="12" rx="3" /><path d="M15.5 8.5V6.5a3 3 0 0 0-3-3h-6a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h2" /></svg>;
const Crown = () => <svg className="crown" viewBox="0 0 24 24" role="img" aria-label="Capitaine"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-1.8 11H4.8Z" /></svg>;
const More = () => <svg className="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>;
const Letters = ({ code, size = code.length, typing }) => (
  <p className="letters" aria-hidden="true" style={{ '--n': size }}>
    {Array.from({ length: size }, (_, i) => <b key={i} className={code[i] ? '' : `is-empty${typing && i === code.length ? ' is-next' : ''}`}>{code[i]}</b>)}
  </p>
);

function Code({ league }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/#/ligues?code=${league.invite_code}`;
  const copy = text => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {});
  const share = () => (navigator.share
    ? navigator.share({ title: league.name, text: `Rejoins ${league.name} avec le code ${league.invite_code}`, url: link }).catch(() => {})
    : copy(link));
  return (
    <section className="code" data-game="fiftyOne">
      <h2>{copied ? 'Copié' : 'Le code'}</h2>
      <span className="sr">{league.invite_code}</span><Letters code={league.invite_code} />
      <div><button type="button" className="go" onClick={share}>Partager</button><button type="button" className="go go--copy" aria-label="Copier le code" onClick={() => copy(league.invite_code)}><CopyIcon /></button></div>
    </section>
  );
}

function Requests({ league, token, onChange }) {
  const inside = league.members.filter(m => m.is_active !== false).length; // quelqu'un entre : on relit
  const { data, reload } = useApi(`requests:${league.id}:${inside}`, () => api.fetchJoinRequests(token, league.id));
  if (!data?.length) return null;
  const decide = (id, action) => api.decideJoinRequest(token, league.id, id, action).then(() => { reload(); if (action === 'accept') onChange(); }).catch(() => {});
  return (
    <section className="board requests">
      <header className="board__head"><h2>Ils veulent entrer</h2></header>
      {data.map(r => (
        <div key={r.player_id} className="board__row"><Head name={r.name} size={48} /><b className="board__name"><Fit>{r.display_name || r.name}</Fit></b>
          <button type="button" className="go go--small" onClick={() => decide(r.player_id, 'accept')}>Oui</button><button type="button" className="go go--small go--calm" onClick={() => decide(r.player_id, 'reject')}>Non</button></div>
      ))}
    </section>
  );
}

/** La ligue ouverte : sa photo, son code, ses joueurs, ses réglages. */
function Current({ league }) {
  const { player: me, token } = useAuth();
  const { refresh, activateLeague, activeLeague, addMember, removeMember, setRole, setWebhook, deleteLeague } = useLeague();
  const { of } = usePlayers();
  const [sheet, setSheet] = useState(null); // 'add' | 'news' | 'edit' | 'leave' | { member }
  const [error, busy, run] = useAction();
  const { data: everyone } = useApi(sheet === 'add' ? 'everyone' : null, () => import('../api/players.js').then(m => m.fetchPlayers()));

  const active = league.members.filter(m => m.is_active !== false), former = league.members.filter(m => m.is_active === false);
  const tavern = league.owner_id === null, isOwner = league.owner_id === me.id;
  const isAdmin = !tavern && (isOwner || active.find(m => m.id === me.id)?.role === 'admin');
  const known = new Set(league.members.map(m => m.name));
  const close = () => setSheet(null);
  const privacy = PRIVACY.find(p => p[0] === league.privacy_level)?.[1];
  const leave = async () => {
    const ok = await run(() => (isOwner ? deleteLeague(league.id) : removeMember(league.id, me.id)));
    if (ok && !isOwner && activeLeague?.id === league.id) activateLeague(league.id); // la bascule l'oublie
    close();
  };
  return (
    <>
      <section className="team" data-game="mexicain"><PapelPicado className="team__papel" /><TeamPhoto fighters={active.map(m => of(m.name).fighter)} /><div><h1><Fit>{league.name}</Fit></h1>{league.motto && <p>« {league.motto} »</p>}</div></section>
      {!tavern && <Code league={league} />}
      {isAdmin && league.privacy_level === 'APPLICATION' && <Requests league={league} token={token} onChange={refresh} />}
      <section className="board members">
        <header className="board__head"><h2>{plural(active.length, 'joueur')}</h2><i>{privacy?.toLowerCase()}</i></header>
        <div>
          {active.map(m => (
            <button key={m.id} type="button" className="board__row" onClick={() => setSheet({ member: m })}>
              <Head name={m.name} size={48} /><b className="board__name"><Fit>{of(m.name).label}</Fit></b>
              {m.role === 'owner' ? <Crown /> : m.role === 'admin' ? <em>admin</em> : null}
            </button>
          ))}
          {isAdmin && <button type="button" className="board__row board__row--add" onClick={() => setSheet('add')}><b className="board__name">Ajouter un joueur</b><More /></button>}
        </div>
      </section>
      <section className="board settings">
        <header className="board__head"><h2>Réglages</h2></header>
        {isAdmin && <button type="button" className="board__row" onClick={() => setSheet('news')}><b className="board__name">Annonces et Meet<small>{league.webhook_url ? 'dans votre salon' : 'pas encore branchées'}{league.call_url ? ', Meet prêt' : ', Meet à ajouter'}</small></b>{league.webhook_url ? <CricketMark marks={3} /> : <More />}</button>}
        {isAdmin && <button type="button" className="board__row" onClick={() => setSheet('edit')}><b className="board__name">Nom et devise</b><More /></button>}
        <Link to="/palmares" className="board__row"><b className="board__name">Saisons passées</b><More /></Link>
        <button type="button" className="board__row" onClick={() => setSheet('leave')}><b className="board__name">{isOwner ? 'Supprimer' : 'Quitter'}</b><More /></button>
        {error && <p className="fail">{error}</p>}
      </section>

      {sheet?.member && <MemberSheet member={sheet.member} isOwner={isOwner && sheet.member.id !== me.id} onClose={close}
        canRemove={isAdmin && sheet.member.id !== me.id && sheet.member.id !== league.owner_id && (isOwner || sheet.member.role !== 'admin')}
        onRole={role => setRole(league.id, sheet.member.id, role)} onRemove={() => removeMember(league.id, sheet.member.id)} />}
      {sheet === 'add' && <AddSheet onClose={close} onAdd={name => addMember(league.id, name)} former={former.map(m => m.name)} candidates={(everyone ?? []).map(p => p.name).filter(n => !known.has(n))} />}
      {sheet === 'news' && <NewsSheet league={league} token={token} onClose={close} onSave={links => setWebhook(league.id, links)} />}
      {sheet === 'edit' && <LeagueForm league={league} onClose={close} onSave={fields => api.updateLeague(token, league.id, fields).then(refresh)} />}
      <ConfirmModal open={sheet === 'leave'} danger busy={busy} onCancel={close} onConfirm={leave}
        title={isOwner ? `Supprimer ${league.name}\u00a0?` : `Quitter ${league.name}\u00a0?`} confirmLabel={isOwner ? 'Supprimer la ligue' : 'Quitter'}
        message={isOwner ? 'La ligue disparaît pour tout le monde. Les parties et les Elo sont gardés.' : 'Tes parties et ton Elo sont gardés. Tu pourras revenir avec le code.'} />
    </>
  );
}

/** Une ligue où je ne suis pas en ce moment. */
function Other({ league, players, host, action, done, onClick }) {
  const { of, seat } = usePlayers();
  return (
    <article className="other" style={host ? seat(host) : { '--seat': 'var(--mx-violet)' }}>
      {host && <img alt="" src={duelImage(of(host).fighter)} />}
      <div><b><Fit>{league.name}</Fit></b><span>{plural(players, 'joueur')}</span></div>
      <button type="button" className="go go--small" disabled={done} onClick={onClick}>{action}</button>
    </article>
  );
}

function Join({ initial }) {
  const { joinLeague, activateLeague, activeLeague } = useLeague();
  const [code, setCode] = useState(initial);
  const [error, busy, run] = useAction();
  const submit = async e => {
    e.preventDefault();
    await run(async () => {
      const league = await joinLeague(code);
      setCode('');
      if (league?.id && league.id !== activeLeague?.id) activateLeague(league.id);
    });
  };
  return (
    <form className="join" data-game="cricket" onSubmit={submit}>
      <h2>Rejoindre une ligue</h2>
      <label className="join__code"><Letters code={code} size={Math.max(6, code.length)} typing />
        <input value={code} maxLength={7} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck="false" aria-label="Code de la ligue" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
      {error && <p className="fail">{error}</p>}
      <button className="go" disabled={busy || code.length < 6}>Rejoindre</button>
    </form>
  );
}

export default function Leagues() {
  const { player, token } = useAuth();
  const { leagues, activeLeague, activateLeague, createLeague, joinDirect } = useLeague();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [asked, setAsked] = useState({});
  const { data: open } = useApi(player ? `open:${leagues.length}` : null, () => api.fetchPublicLeagues(token));

  if (!player) return <Welcome next={`/ligues${params.get('code') ? `?code=${params.get('code')}` : ''}`} />;
  const current = activeLeague ?? leagues.find(l => l.owner_id !== null) ?? leagues[0];
  const others = leagues.filter(l => l !== current), mine = new Set(leagues.map(l => l.id));
  const found = open?.filter(l => !mine.has(l.id)) ?? [];
  const enter = league => joinDirect(league.id)
    .then(() => setAsked(a => ({ ...a, [league.id]: 'Demandé' })))
    .catch(e => setAsked(a => ({ ...a, [league.id]: explain(e) })));
  const showForm = creating || params.get('new') === '1';
  return (
    <main className="page leagues">
      {current && <Current key={current.id} league={current} />}
      {others.length > 0 && <section className="others"><Title>Mes autres ligues</Title>{others.map(l => <Other key={l.id} league={l} players={l.players.length} host={l.players[0]} action="Y aller" onClick={() => { activateLeague(l.id); window.scrollTo(0, 0); }} />)}</section>}
      {found.length > 0 && <section className="others"><Title>À découvrir</Title>{found.map(l => <Other key={l.id} league={l} players={l.member_count} action={asked[l.id] ?? (l.privacy_level === 'APPLICATION' ? 'Demander' : 'Entrer')} done={l.id in asked} onClick={() => enter(l)} />)}</section>}
      <Join initial={params.get('code')?.toUpperCase() ?? ''} />
      <section className="create" data-game="x501"><h2>Créer la tienne</h2><button type="button" className="go" onClick={() => setCreating(true)}>Créer</button></section>
      {showForm && <LeagueForm onClose={() => { setCreating(false); setParams({}, { replace: true }); }} onSave={async fields => { const l = await createLeague({ ...fields, icon: 'target' }); if (l?.id) activateLeague(l.id); }} />}
    </main>
  );
}
