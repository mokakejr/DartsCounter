import './Pick.css';

/** Un choix parmi quelques-uns, tous visibles. items : [{ id, label, hint }]. */
export default function Pick({ name, items, value, onChange }) {
  const hint = items.find(i => i.id === value)?.hint;
  return (
    <div>
      <div className={`pick${items.length > 3 ? ' pick--grid' : ''}`} role="group" aria-label={name}>
        {items.map(i => <button key={String(i.id)} aria-pressed={i.id === value} onClick={() => onChange(i.id)}>{i.label}</button>)}
      </div>
      {hint && <p className="pick__hint">{hint}</p>}
    </div>
  );
}
