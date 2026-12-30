import { useState } from 'react';
import toast from 'react-hot-toast';
import { RECORDED_NOTE, isReference } from '../utils/booking.js';
import ReferenceField from './ReferenceField.jsx';
import '../styles/phase5b.css';

// A button that opens a small form for the bank reference.
// onSubmit(reference) must return a promise; its error text is shown exactly.
export default function ShareForm({ button, icon, label, onSubmit }) {
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) {
    return <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>{icon} {button}</button>;
  }

  async function submit(e) {
    e.preventDefault();
    setTried(true);
    setError('');
    if (!isReference(reference)) return;
    setBusy(true);
    try {
      await onSubmit(reference);
      toast.success('Payment recorded');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="token-box share-form" onSubmit={submit} noValidate>
      <ReferenceField value={reference} onChange={setReference} showError={tried} label={label} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="share-form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <span className="spinner spinner--sm" /> : icon} {button}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => setOpen(false)} disabled={busy}>Not now</button>
      </div>
      <p className="muted small">{RECORDED_NOTE}</p>
    </form>
  );
}
