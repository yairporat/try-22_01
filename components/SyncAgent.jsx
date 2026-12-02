'use client';

// מפעיל את הסנכרון בין מכשירים (lib/sync.js) בכל דף.
import { useEffect } from 'react';
import { installSync } from '../lib/sync';

export default function SyncAgent() {
  useEffect(() => {
    installSync();
  }, []);
  return null;
}
