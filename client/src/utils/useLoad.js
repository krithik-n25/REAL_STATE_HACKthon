import { useCallback, useEffect, useState } from 'react';

// Load data when a component opens. load must be a stable function (module level or useCallback).
export function useLoad(load) {
  const [state, setState] = useState({ data: null, error: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ data: null, error: '' });
    load()
      .then((data) => { if (!cancelled) setState({ data, error: '' }); })
      .catch((e) => { if (!cancelled) setState({ data: null, error: e.message }); });
    return () => { cancelled = true; };
  }, [load, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
