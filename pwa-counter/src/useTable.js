import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { marimba, vibrate } from './juice.js';
import { pseudo } from './names.js';
import { clearResume, saveResume } from './resume.js';
import { useLiveMatch } from './useLiveMatch.js';

const PASS_MS = 1500; // le temps de voir la 3ᵉ fléchette, et d'annuler
const NOTE_MS = 3000;
const uid = () => Math.random().toString(36).slice(2);

/**
 * La table d'une partie. Le jeu tourne toujours comme sur un seul téléphone ; à
 * distance, chaque changement de `table` part aux autres téléphones, qui le
 * posent chez eux avec `load`. L'historique suit : on annule de n'importe où,
 * même quand le tour est déjà passé ailleurs.
 *
 * nav     : l'état de navigation (joueurs, liveId, remote, mine…)
 * current : celui qui joue
 * table   : l'état du jeu, en JSON
 * history : les états d'avant, du même format
 * load    : (table, history) => pose un état reçu
 *
 * Chaque table porte un id et celui de la table d'où elle part (`base`). Le
 * serveur ne prend que ce qui part de la dernière : si deux téléphones jouent au
 * même instant, le second reçoit la table commune et repart de là.
 */
export function useTable(nav, { players, current, table, history, finished, load }) {
  const navigate = useNavigate();
  const remote = !!nav?.remote;
  const liveId = nav?.liveId ?? null;
  const [mine, setMine] = useState(nav?.mine ?? []);
  const [here, setHere] = useState(players);
  const [covering, setCovering] = useState([]); // les absents pour qui on joue
  const [online, setOnline] = useState(true);
  const [alone, setAlone] = useState(false); // le serveur ne connaît plus la partie
  const [note, setNote] = useState(null);
  const [call, setCall] = useState(null); // le lien d'appel de la ligue

  const ids = useRef([null]); // les tables par lesquelles on est passé, la dernière est l'actuelle
  const synced = useRef(JSON.stringify([table, 0]));
  const start = useRef(table);
  const latest = useRef(null);
  latest.current = { table, history };

  const isMine = name => !remote || alone || mine.includes(name) || covering.includes(name);
  const myTurn = isMine(current);

  function receive(id, state, past) {
    ids.current.push(id);
    synced.current = JSON.stringify([state, past.length]);
    latest.current = { table: state, history: past };
    load(state, past);
  }

  const live = useLiveMatch(liveId, remote ? mine : [players[0]], {
    keep: remote,
    onStatus: setOnline,
    onClose: code => { if (code === 4404) setAlone(true); },
    onEvent(e) {
      if (!remote) return;
      const now = latest.current;
      if (e.event === 'SEATS') {
        setMine(e.mine);
        if (e.call) setCall(e.call.url);
        setHere(e.here);
        // Celui qui revient reprend sa place.
        setCovering(list => list.filter(n => here.includes(n) || !e.here.includes(n)));
      } else if (e.event === 'STATE' && e.table && e.table.id !== ids.current.at(-1)) {
        const { id, steps } = e.table;
        // On a joué pendant la coupure : c'est nous qui avons la dernière table.
        if (ids.current.includes(id)) {
          emit({ event: 'TABLE', id: ids.current.at(-1), base: id, depth: now.history.length, state: now.table });
        } else receive(id, steps.at(-1), steps.slice(0, -1));
      } else if (e.event === 'TABLE' && e.reset) {
        if (e.steps.length && e.id !== ids.current.at(-1)) receive(e.id, e.steps.at(-1), e.steps.slice(0, -1));
      } else if (e.event === 'TABLE') {
        if (e.base !== ids.current.at(-1)) emit({ event: 'TABLE' }); // il nous en manque : on redemande tout
        else receive(e.id, e.state, e.depth > now.history.length ? [...now.history, now.table] : now.history.slice(0, e.depth));
      } else if (e.event === 'MOMENT' && e.kind === 'undo' && !mine.includes(e.by?.[0])) {
        setNote(e.by?.length === 1 ? [pseudo(e.by[0]), 'a annulé'] : ['Coup annulé']);
      } else if (e.event === 'NEXT') {
        navigate(`/lobby/${e.match_id}`, { state: { mine } });
      }
    },
  });
  const { emit } = live;

  // Ce qui vient d'être joué ici part aux autres.
  useEffect(() => {
    const now = JSON.stringify([table, history.length]);
    if (!remote || now === synced.current) return;
    synced.current = now;
    const send = (depth, state) => {
      const id = uid();
      emit({ event: 'TABLE', id, base: ids.current.at(-1), depth, state });
      ids.current.push(id);
    };
    if (ids.current.length === 1) send(0, start.current); // la table de départ, pour pouvoir y revenir
    send(history.length, table);
  });

  // C'est à nous alors que quelqu'un jouait ailleurs : le téléphone le dit.
  const held = useRef(myTurn);
  useEffect(() => {
    if (remote && myTurn && !held.current && !finished) {
      vibrate([40, 60, 40]);
      marimba(4);
      setTimeout(() => marimba(7), 110);
    }
    held.current = myTurn;
  }, [remote, myTurn, finished]);

  // On ne joue à la place d'un présent que le temps de son tour.
  useEffect(() => {
    setCovering(list => list.filter(n => n === current || !here.includes(n)));
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  // Quitter ou fermer l'onglet par erreur : « Reprendre » attend sur l'accueil.
  useEffect(() => {
    if (!remote) return;
    if (finished) clearResume();
    else saveResume(`/lobby/${liveId}`, players, { nav: { ...nav, mine } });
  }, [mine, finished]); // eslint-disable-line react-hooks/exhaustive-deps

  useAwake(remote && !finished);

  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [note]);

  /** Quitter. À distance, les autres continuent ; en local, la partie s'arrête. */
  function leave() {
    if (!remote) {
      emit({ event: 'MATCH_FINISHED', aborted: true });
      clearResume();
    }
    navigate('/');
  }

  /** À distance : un joueur de plus ou de moins, un autre jeu. Le lien reste le même. */
  function regroup() {
    navigate('/setup', { state: { mode: nav.mode, again } });
  }

  const again = remote ? { follows: liveId, mine } : undefined; // la suivante, avec les mêmes téléphones
  return {
    ...live,
    emit: useCallback(event => emit(event.kind === 'undo' ? { ...event, by: mine } : event), [emit, mine]),
    remote,
    isMine,
    myTurn,
    leave,
    regroup,
    again,
    voices: remote ? mine : players, // qui peut répondre aux gradins depuis cet écran
    bar: {
      remote, players, current, isMine, note, alone, online, mine, call,
      fighters: nav?.fighters,
      away: players.filter(n => !here.includes(n) && !isMine(n)),
      onCover: name => setCovering(list => [...list, name]),
    },
  };
}

/** À distance, le tour passe tout seul : personne n'attend un bouton. */
export function useAutoPass(on, pass) {
  const latest = useRef(null);
  latest.current = pass;
  useEffect(() => {
    if (!on) return undefined;
    const t = setTimeout(() => latest.current(), PASS_MS);
    return () => clearTimeout(t);
  }, [on]);
}

/** L'écran ne s'éteint pas pendant que les autres jouent. */
function useAwake(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null;
    let done = false;
    const hold = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(l => { if (done) l.release(); else lock = l; }).catch(() => {});
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', hold);
      lock?.release().catch(() => {});
    };
  }, [on]);
}
