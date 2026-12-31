/** Un choix parmi quelques-uns. options : [[valeur, libellé, précision?], …] */
export default function Picks({ label, options, value, onChange, row }) {
  return (
    <div className={`picks${row ? ' picks--row' : ''}`} role="radiogroup" aria-label={label}>
      {options.map(([key, text, hint]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}>{text}{hint && <small>{hint}</small>}</button>
      ))}
    </div>
  );
}
