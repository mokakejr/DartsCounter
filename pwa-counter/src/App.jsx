import { Routes, Route, useLocation } from 'react-router-dom';
import PlayHome from './screens/PlayHome.jsx';
import PlaySetup from './screens/PlaySetup.jsx';
import ShanghaiGame from './screens/ShanghaiGame.jsx';
import CricketGame from './screens/CricketGame.jsx';
import FiftyOneGame from './screens/FiftyOneGame.jsx';
import Bob27Game from './screens/Bob27Game.jsx';
import RoundTheClockGame from './screens/RoundTheClockGame.jsx';
import KillerGame from './screens/KillerGame.jsx';
import HalveItGame from './screens/HalveItGame.jsx';
import GolfGame from './screens/GolfGame.jsx';
import VolleyGame from './screens/VolleyGame.jsx';
import X01Game from './screens/X01Game.jsx';
import MexicainGame from './screens/MexicainGame.jsx';
import WatchGame from './screens/WatchGame.jsx';
import RemoteLobby from './screens/RemoteLobby.jsx';
import ChallengeGame from './screens/ChallengeGame.jsx';
import TournamentAttempt from './screens/TournamentAttempt.jsx';
import BracketMatch from './screens/BracketMatch.jsx';
import BracketEnd from './components/BracketEnd.jsx';
import CapsulesEnd from './components/CapsulesEnd.jsx';
import { useLatestVersion } from './version.js';

export default function App() {
  useLatestVersion(useLocation().pathname);
  return (
    <>
    <Routes>
      <Route path="/" element={<PlayHome />} />
      <Route path="/setup" element={<PlaySetup />} />
      <Route path="/shanghai" element={<ShanghaiGame />} />
      <Route path="/cricket" element={<CricketGame />} />
      <Route path="/super-cricket" element={<CricketGame />} />
      <Route path="/51" element={<FiftyOneGame />} />
      <Route path="/bob27" element={<Bob27Game />} />
      <Route path="/round-the-clock" element={<RoundTheClockGame />} />
      <Route path="/killer" element={<KillerGame />} />
      <Route path="/halve-it" element={<HalveItGame />} />
      <Route path="/301" element={<X01Game />} />
      <Route path="/501" element={<X01Game />} />
      <Route path="/handicap" element={<X01Game />} />
      <Route path="/patate" element={<VolleyGame key="patate" />} />
      <Route path="/roi" element={<VolleyGame key="roi" />} />
      <Route path="/golf" element={<GolfGame />} />
      <Route path="/mexicain" element={<MexicainGame />} />
      <Route path="/watch/:matchId" element={<WatchGame />} />
      <Route path="/lobby/:matchId" element={<RemoteLobby />} />
      <Route path="/challenge" element={<ChallengeGame />} />
      <Route path="/essai/:tournamentId" element={<TournamentAttempt />} />
      <Route path="/match/:bracketId/:number" element={<BracketMatch />} />
      <Route path="*" element={<PlayHome />} />
    </Routes>
    <BracketEnd />
    <CapsulesEnd />
    </>
  );
}
