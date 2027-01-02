import { decorShapes } from './decors.js';
import './Decor.css';

/** Le décor gagné avec un niveau, derrière le perso, à la couleur de --seat. */
export default function Decor({ id }) {
  const shapes = decorShapes(id);
  return shapes && <svg className={`decor${id === 'or' ? ' decor--gold' : ''}`} viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" dangerouslySetInnerHTML={{ __html: shapes }} />;
}
