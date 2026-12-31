import Sheet from '../ui/Sheet.jsx';

/** Une action qu'on ne rattrape pas : on la nomme, puis on confirme. */
export default function ConfirmModal({ open, title, message, confirmLabel = 'Confirmer', danger, busy, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <Sheet title={title} onClose={onCancel}>
      <h2>{title}</h2>
      {message && <p className="sheet__text">{message}</p>}
      <button type="button" className={`go${danger ? ' go--danger' : ''}`} disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
      <button type="button" className="go go--calm" onClick={onCancel}>Annuler</button>
    </Sheet>
  );
}
