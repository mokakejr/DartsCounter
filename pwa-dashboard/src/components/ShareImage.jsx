import { useEffect, useState } from 'react';

/** Une image du serveur, et le bouton pour l'envoyer : le partage du téléphone,
 *  ou l'enregistrement. id : ce qui la rend différente d'une autre. */
export default function ShareImage({ id, load, file, alt, className, children }) {
  const [card, setCard] = useState(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let url, alive = true;
    setFailed(false);
    load()
      .then(blob => { if (alive) { url = URL.createObjectURL(blob); setCard({ url, file: new File([blob], `${file}.jpg`, { type: 'image/jpeg' }) }); } })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [id, file, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  const files = card && { files: [card.file] };
  const shares = card && navigator.canShare?.(files);
  return (
    <div className={className}>
      {card ? <img alt={alt} src={card.url} /> : !failed && <span className="spinner" />}
      {children}
      {failed && <button type="button" className="go" onClick={() => setTurn(t => t + 1)}>Réessayer</button>}
      {card && (shares
        ? <button type="button" className="go" onClick={() => navigator.share(files).catch(() => {})}>Partager</button>
        : <a className="go" href={card.url} download={card.file.name}>Enregistrer l’image</a>)}
    </div>
  );
}
