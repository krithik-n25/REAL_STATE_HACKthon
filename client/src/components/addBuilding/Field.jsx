// Label + control + error text. group = several controls inside (a <div>, so clicking the label never presses a button).
export default function Field({ label, error, wide = false, group = false, children }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={`field ${wide ? 'field--wide' : ''} ${error ? 'has-error' : ''}`} role={group ? 'group' : undefined} aria-label={group ? label : undefined}>
      <span className="field-label">{label}</span>
      {children}
      {error && <span className="field-error">{error}</span>}
    </Tag>
  );
}

// A row of pills, one can be chosen.
export function Choice({ label, options, value, onChange, text = (o) => o }) {
  return (
    <div className="segmented glass-pill" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={value === o} className={value === o ? 'active' : ''} onClick={() => onChange(o)}>
          {text(o)}
        </button>
      ))}
    </div>
  );
}
