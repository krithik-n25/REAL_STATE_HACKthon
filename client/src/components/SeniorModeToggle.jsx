import { Accessibility } from 'lucide-react';
import { useSeniorMode } from '../context/SeniorModeContext.jsx';

// Navbar switch: big, clear ON / OFF state (not only colour – the word changes too).
export default function SeniorModeToggle() {
  const { senior, toggleSenior } = useSeniorMode();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={senior}
      className={`senior-toggle glass-pill ${senior ? 'is-on' : ''}`}
      onClick={toggleSenior}
      title={senior ? 'Turn Senior Mode off' : 'Turn Senior Mode on – bigger text, easy-access flats'}
    >
      <Accessibility size={17} strokeWidth={2.2} />
      <span className="senior-toggle-label">Senior Mode</span>
      <span className="senior-toggle-track" aria-hidden="true">
        <span className="senior-toggle-knob" />
      </span>
      <span className="senior-toggle-state">{senior ? 'ON' : 'OFF'}</span>
    </button>
  );
}
