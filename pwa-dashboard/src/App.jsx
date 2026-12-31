import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/useAuth.jsx';
import { useApi } from './lib/useApi.js';
import { useChallenges } from './lib/useChallenges.js';
import { LeagueProvider, useLeague } from './lib/useLeague.jsx';
import { PlayersProvider } from './lib/usePlayers.jsx';
import { fetchProfile } from './api/players.js';
import OwnLeague from './components/OwnLeague.jsx';
import { Tabs, Top } from './components/Shell.jsx';
import League from './routes/League.jsx';

// Les autres pages se chargent quand on y va.
const Player = lazy(() => import('./routes/Player.jsx'));
const Players = lazy(() => import('./routes/Players.jsx'));
const Trophies = lazy(() => import('./routes/Trophies.jsx'));
const Games = lazy(() => import('./routes/Games.jsx'));
const Leagues = lazy(() => import('./routes/Leagues.jsx'));
const Challenges = lazy(() => import('./routes/Challenges.jsx'));
const Seasons = lazy(() => import('./routes/Seasons.jsx'));
const RankGuide = lazy(() => import('./routes/RankGuide.jsx'));
const XpGuide = lazy(() => import('./routes/XpGuide.jsx'));
const Welcome = lazy(() => import('./routes/Welcome.jsx'));
const Login = lazy(() => import('./routes/Login.jsx'));
const MyProfile = lazy(() => import('./routes/MyProfile.jsx'));
const Admin = lazy(() => import('./routes/Admin.jsx'));
const Styleguide = lazy(() => import('./routes/Styleguide.jsx'));

const Wait = () => <main className="page page--wait" aria-busy="true"><span className="spinner" /></main>;

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

/** Mon Elo pour le haut de page, relu quand je change de page. */
function useMyElo(name, pathname) {
  const { data } = useApi(name ? `${name}:${pathname}` : null, () => fetchProfile(name));
  return data?.elo;
}

function Pages() {
  const { player, ready } = useAuth();
  const { leagues, scope, ready: leaguesReady } = useLeague();
  const { pathname } = useLocation();
  const elo = useMyElo(player?.name, pathname);
  const { rows } = useChallenges(scope);

  // La référence du design system se consulte aussi serveur éteint.
  if (pathname === '/styleguide') return <Suspense fallback={<Wait />}><Styleguide /></Suspense>;
  if (!ready || !leaguesReady) return <Wait />;

  // Il faut un compte et une ligue pour la page Ligue ; tout le reste est ouvert.
  const home = player && leagues.length > 0 ? <League /> : <Welcome hasAccount={!!player} />;
  return (
    <>
      <ScrollTop />
      <Top elo={elo} news={rows?.some(t => t.phase !== 'past')} />
      <Suspense fallback={<Wait />}>
        <Routes>
          <Route path="/" element={home} />
          <Route path="/profils" element={<Players />} />
          <Route path="/joueur/:name" element={<Player />} />
          <Route path="/trophees" element={<Trophies />} />
          <Route path="/parties" element={<Games />} />
          <Route path="/ligues" element={<Leagues />} />
          <Route path="/tournois" element={<Challenges />} />
          <Route path="/palmares" element={<Seasons />} />
          <Route path="/rangs" element={<RankGuide />} />
          <Route path="/xp" element={<XpGuide />} />
          <Route path="/login" element={<Login />} />
          <Route path="/profile" element={<MyProfile />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={home} />
        </Routes>
      </Suspense>
      <OwnLeague />
      <Tabs />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <LeagueProvider>
        <PlayersProvider><Pages /></PlayersProvider>
      </LeagueProvider>
    </AuthProvider>
  );
}
