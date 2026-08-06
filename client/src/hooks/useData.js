import { useCallback, useEffect, useState } from 'react';

// Loads data from an async fn on mount (and when `deps` change). Returns
// { data, loading, error, reload } — reload re-runs the fetcher.
export function useData(fetcher, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const run = useCallback(() => {
    setLoading(true);
    setError('');
    return fetcher()
      .then((d) => setData(d))
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false));
  }, deps); // eslint-disable-line no-use-before-define -- deps intentionally dynamic

  useEffect(() => {
    run();
  }, [run]);

  return { data, loading, error, reload: run, setData };
}
