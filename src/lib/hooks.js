'use client';

import { useCallback, useState } from 'react';

// Wraps an async action with loading + error state.
export function useSubmit() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async (fn) => {
    setError('');
    setLoading(true);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);
  return { loading, error, run, setError };
}
