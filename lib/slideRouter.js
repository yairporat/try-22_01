'use client';

// כמו useRouter של Next, אבל המעבר בין המסכים בהחלקה (lib/slide.js)
import { useMemo } from 'react';
import { useRouter as useNextRouter } from 'next/navigation';
import { slideNav } from './slide';

export function useRouter() {
  const router = useNextRouter();
  return useMemo(() => {
    const wrap = (method) => (href, options) => {
      const { slide, ...rest } = options || {};
      const to = href === '/' ? '/new' : href; // "/" רק מפנה ל-/new – הולכים ישר לשם
      slideNav(to, () => router[method](to, rest), slide);
    };
    return { ...router, push: wrap('push'), replace: wrap('replace') };
  }, [router]);
}
