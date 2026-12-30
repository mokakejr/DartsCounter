import { censorName } from '../censor.js';
import Mascot, { mascotFor } from './Mascot.jsx';
import { AWARDS } from './commentary.js';
import { crowdAwards } from './story.js';
import './Awards.css';

/** Le palmarès des gradins : l'Oracle, le Pigeon, la Grande Gueule… */
export default function Awards({ story, fans, colorOf }) {
  const awards = crowdAwards(story, fans);
  if (!awards.length) return null;
  return (
    <ul className="awards">
      {awards.map(a => (
        <li key={a.id} className="awards__one">
          <Mascot id={mascotFor(a.name, fans[a.name]?.avatar)} scarf={colorOf?.(fans[a.name]?.side)} mood="cheer" />
          <p><b>{AWARDS[a.id].title}</b>{censorName(a.name)}<small>{AWARDS[a.id].text(a.score)}</small></p>
        </li>
      ))}
    </ul>
  );
}
