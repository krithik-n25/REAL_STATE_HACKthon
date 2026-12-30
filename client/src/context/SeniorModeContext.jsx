import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';

// Senior Citizen Mode = one CSS class on <body> (theme.css makes everything bigger + higher contrast)
// plus an automatic "senior friendly" filter in the FilterBar.
const KEY = 'aashray_senior';
const SeniorModeContext = createContext(null);

function readSaved() {
  try { return localStorage.getItem(KEY) === 'true'; } catch { return false; }
}

export function SeniorModeProvider({ children }) {
  const [senior, setSeniorState] = useState(readSaved);

  useEffect(() => {
    document.body.classList.toggle('senior-mode', senior);
    try { localStorage.setItem(KEY, String(senior)); } catch { /* private mode – ignore */ }
  }, [senior]);

  const setSenior = useCallback((on) => {
    setSeniorState(on);
    if (on) toast('Senior Mode on – showing easy-access flats (low floor, near lift)', { id: 'senior-on', duration: 4000 });
  }, []);
  const toggleSenior = useCallback(() => setSenior(!senior), [senior, setSenior]);

  const value = useMemo(() => ({ senior, setSenior, toggleSenior }), [senior, setSenior, toggleSenior]);
  return <SeniorModeContext.Provider value={value}>{children}</SeniorModeContext.Provider>;
}

export function useSeniorMode() {
  const ctx = useContext(SeniorModeContext);
  if (!ctx) throw new Error('useSeniorMode must be used inside SeniorModeProvider');
  return ctx;
}
