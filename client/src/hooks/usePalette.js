import { useEffect, useState } from 'react';

// Theme-aware chart colors. Values are from the validated categorical palette
// (dataviz skill) — income=aqua, expense=orange — stepped per surface. Recharts
// needs concrete hex props, so we resolve them from the OS/theme here.
const LIGHT = {
  income: '#1baf7a',
  expense: '#eb6834',
  axis: '#52514e',
  grid: '#e7e7e3',
  surface: '#ffffff',
  fallback: '#8d99ae',
};
const DARK = {
  income: '#199e70',
  expense: '#d95926',
  axis: '#c3c2b7',
  grid: '#33322f',
  surface: '#1e293b',
  fallback: '#8d99ae',
};

export function usePalette() {
  const [dark, setDark] = useState(
    () => window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return dark ? DARK : LIGHT;
}
