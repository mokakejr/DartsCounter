import capsule from './capsule.webp';
import './Capsules.css';

const fmt = new Intl.NumberFormat('fr-FR');

/** Un nombre de capsules, avec la capsule devant. `plus` : un gain. */
export default function Capsules({ n, plus }) {
  return <span className="caps" aria-label={`${plus ? 'plus ' : ''}${fmt.format(n)} capsules`}><img alt="" src={capsule} />{plus && '+'}{fmt.format(n)}</span>;
}
