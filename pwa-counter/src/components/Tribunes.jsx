import { useEffect, useState } from 'react';
import { apiGet } from '../api/client.js';
import { censorName } from '../censor.js';
import Awards from '../watch/Awards.jsx';
import Mascot, { mascotFor } from '../watch/Mascot.jsx';
import { createStory } from '../watch/story.js';
import './Tribunes.css';

/**
 * Le Vestiaire (Epic 14.3) : une fois la pression retombée, les joueurs
 * découvrent ce qui s'est passé dans les gradins — le palmarès, puis ce qu'on
 * a dit d'eux. Rendu sous le podium de fin de partie.
 */
export default function Tribunes({ liveId }) {
  const [match, setMatch] = useState(null);

  useEffect(() => {
    if (!liveId) return;
    apiGet(`/live/matches/${liveId}`, { include: 'chat' }).then(setMatch).catch(() => {});
  }, [liveId]);

  const { chat = [], fans = {} } = match ?? {};
  if (!Object.keys(fans).length && !chat.length) return null;

  return (
    <section className="tribunes">
      <h2 className="tribunes__title">Pendant ce temps, dans les gradins</h2>
      <Awards story={createStory(match)} fans={fans} />
      {chat.length > 0 && (
        <ol className="tribunes__list">
          {chat.map((m, i) => (
            <li key={i} className="tribunes__msg">
              <Mascot id={mascotFor(m.sender_id, m.avatar)} />
              <p><b>{censorName(m.sender_id)}</b>{m.message}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
