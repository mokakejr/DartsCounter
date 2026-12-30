import './Face.css';

/** La pastille d'un joueur : sa photo ou son initiale, à la couleur de sa place
 *  (0 = premier à jouer). Sans place, elle reste neutre. */
export default function Face({ label, avatar, seat }) {
  const style = seat >= 0 ? { '--seat': `var(--cat-${(seat % 8) + 1})` } : undefined;
  return (
    <span className={`face${seat >= 0 ? ' face--on' : ''}`} style={style} aria-hidden="true">
      {avatar ? <img src={avatar} alt="" /> : [...label][0]?.toUpperCase()}
    </span>
  );
}
