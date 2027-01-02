import { Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/useAuth.jsx';
import { page, useLatestSite } from './lib/fresh.js';
import { useApi } from './lib/useApi.js';
import { usePrepared } from './ui/live.js';
import { useChallenges } from './lib/useChallenges.js';
import { useCups } from './lib/useCups.js';
import { LeagueProvider, useLeague } from './lib/useLeague.jsx';
import { PlayersProvider } from './lib/usePlayers.jsx';
import { fetchProfile } from './api/players.js';
import OwnLeague from './components/OwnLeague.jsx';
import Oops from './components/Oops.jsx';
import { Tabs, Top } from './components/Shell.jsx';
import League from './routes/League.jsx';

// Les autres pages se chargent quand on y va.
const Player = page(() => import('./routes/Player.jsx'));
const Year = page(() => import('./routes/Year.jsx'));
const Players = page(() => import('./routes/Players.jsx'));
const Trophies = page(() => import('./routes/Trophies.jsx'));
const Games = page(() => import('./routes/Games.jsx'));
const Leagues = page(() => import('./routes/Leagues.jsx'));
const Challenges = page(() => import('./routes/Challenges.jsx'));
const NewChallenge = page(() => import('./routes/NewChallenge.jsx'));
const Cup = page(() => import('./routes/Cup.jsx').then(m => ({ default: m.Cup })));
const CupHome = page(() => import('./routes/Cup.jsx'));
const NewCup = page(() => import('./routes/NewCup.jsx'));
const Seasons = page(() => import('./routes/Seasons.jsx'));
const RankGuide = page(() => import('./routes/RankGuide.jsx'));
const XpGuide = page(() => import('./routes/XpGuide.jsx'));
const Welcome = page(() => import('./routes/Welcome.jsx'));
const Login = page(() => import('./routes/Login.jsx'));
const MyProfile = page(() => import('./routes/MyProfile.jsx'));
const Shop = page(() => import('./routes/Shop.jsx'));
const Admin = page(() => import('./routes/Admin.jsx'));
const Evening = page(() => import('./routes/Evening.jsx'));
const Tele = page(() => import('./routes/Tele.jsx'));
const Styleguide = page(() => import('./routes/Styleguide.jsx'));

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
  const { cups } = useCups(scope, 60_000);
  useLatestSite(pathname);
  usePrepared(player?.fighter);

  // La référence du design system se consulte aussi serveur éteint.
  if (pathname === '/styleguide') return <Suspense fallback={<Wait />}><Styleguide /></Suspense>;
  // La télé n'a ni compte ni menus.
  if (pathname.startsWith('/tele/')) return <Suspense fallback={<Wait />}><Routes><Route path="/tele/:id" element={<Tele />} /></Routes></Suspense>;
  if (!ready || !leaguesReady) return <Wait />;

  // Il faut un compte et une ligue pour la page Ligue ; tout le reste est ouvert.
  const home = player && leagues.length > 0 ? <League /> : <Welcome hasAccount={!!player} />;
  return (
    <>
      <ScrollTop />
      <Top elo={elo} news={rows?.some(t => t.phase !== 'past')} cup={cups?.some(c => !c.champion)} />
      <Oops key={pathname}><Suspense fallback={<Wait />}>
        <Routes>
          <Route path="/" element={home} />
          <Route path="/profils" element={<Players />} />
          <Route path="/joueur/:name" element={<Player />} />
          <Route path="/annee/:year/:name" element={<Year />} />
          <Route path="/trophees" element={<Trophies />} />
          <Route path="/parties" element={<Games />} />
          <Route path="/ligues" element={<Leagues />} />
          <Route path="/tournois" element={<Challenges />} />
          <Route path="/tournois/nouveau" element={<NewChallenge />} />
          <Route path="/tournoi" element={<CupHome />} />
          <Route path="/tournoi/nouveau" element={<NewCup />} />
          <Route path="/tournoi/:id" element={<Cup />} />
          <Route path="/soiree/:league" element={<Evening />} />
          <Route path="/soiree/:league/:day" element={<Evening />} />
          <Route path="/palmares" element={<Seasons />} />
          <Route path="/rangs" element={<RankGuide />} />
          <Route path="/xp" element={<XpGuide />} />
          <Route path="/login" element={<Login />} />
          <Route path="/profile" element={<MyProfile />} />
          <Route path="/boutique" element={<Shop />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={home} />
        </Routes>
      </Suspense></Oops>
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
