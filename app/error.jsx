'use client';

import CrashScreen from '../components/CrashScreen';

export default function PageError({ error }) {
  return <CrashScreen error={error} />;
}
