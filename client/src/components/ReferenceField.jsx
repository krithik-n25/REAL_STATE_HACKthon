import { UTR_ERROR, isReference } from '../utils/booking.js';

// UTR / bank reference input. showError = the user already tried to send the form.
export default function ReferenceField({ value, onChange, showError, label = 'UTR / reference number *' }) {
  const bad = showError && !isReference(value);
  return (
    <label className={`field field--wide ${bad ? 'has-error' : ''}`}>
      <span className="field-label">{label}</span>
      <input
        className="input--box"
        maxLength={22}
        placeholder="HDFC26123000012345"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}
      />
      {bad ? <span className="field-error">{UTR_ERROR}</span>
        : <span className="field-help">You find it in your bank or UPI app after paying.</span>}
    </label>
  );
}
