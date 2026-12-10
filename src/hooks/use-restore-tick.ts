import { useEffect, useState } from 'react';

import { onRestored } from '@/services/syncService';

/** Goes up whenever data arrived from the server, so a screen that is already open can reload. */
export function useRestoreTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => onRestored(() => setTick((current) => current + 1)), []);
  return tick;
}
