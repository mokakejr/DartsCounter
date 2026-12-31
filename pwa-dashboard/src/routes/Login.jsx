import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/useAuth.jsx';
import { fighterImage } from '../ui/fighters.js';
import './Login.css';

const ERRORS = { 401: 'Nom ou mot de passe incorrect.', 409: 'Ce nom est déjà pris.', 422: '12 caractères au plus pour le nom, 8 au moins pour le mot de passe.' };

export default function Login() {
  const navigate = useNavigate();
  const { login, signup } = useAuth();
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(params.get('mode') === 'signup');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await (creating ? signup : login)(name.trim(), password);
      navigate(params.get('next') || '/');
    } catch (err) {
      setError(ERRORS[err.status] ?? 'Ça n’a pas marché. Réessaie.');
      setBusy(false);
    }
  }

  return (
    <main className="page login">
      <section className="login__art" data-game={creating ? 'mexicain' : 'cricket'}><img alt="" src={fighterImage(creating ? 'ranger' : 'engineer')} /><h1>{creating ? 'Nouveau joueur' : 'Te revoilà'}</h1></section>
      <form onSubmit={submit}>
        <label className="field"><span>Nom</span><input value={name} maxLength={creating ? 12 : 20} autoComplete="username" autoCapitalize="words" onChange={e => setName(e.target.value)} />
          {creating && <small>Tu as déjà joué sur le compteur ? Mets le même nom, tu gardes tes parties.</small>}</label>
        <label className="field"><span>Mot de passe</span><input type="password" value={password} autoComplete={creating ? 'new-password' : 'current-password'} onChange={e => setPassword(e.target.value)} />
          {creating && <small>8 caractères au moins.</small>}</label>
        {error && <p className="fail" role="alert">{error}</p>}
        <button className="go" disabled={busy || !name.trim() || !password}>{creating ? 'Créer mon compte' : 'Connexion'}</button>
        <button type="button" className="go go--calm" onClick={() => { setCreating(!creating); setError(null); }}>{creating ? 'J’ai déjà un compte' : 'Créer un compte'}</button>
      </form>
    </main>
  );
}
