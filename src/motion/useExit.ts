import { useEffect, useState } from 'react';

/** Keeps the last value for `ms` after it goes, so its exit can be seen. */
export function useExit<T>(value: T | null, ms: number): { shown: T | null; closing: boolean } {
  const [kept, setKept] = useState(value);
  if (value !== null && value !== kept) setKept(value);
  useEffect(() => {
    if (value !== null || kept === null) return;
    const timer = setTimeout(() => setKept(null), ms);
    return () => clearTimeout(timer);
  }, [value, kept, ms]);
  const closing = value === null && kept !== null && ms > 0;
  return { shown: value ?? (closing ? kept : null), closing };
}
