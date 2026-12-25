'use client';

// קישור רגיל שעובר למסך בהחלקה
import Link from 'next/link';
import { useRouter } from '../lib/slideRouter';

export default function SlideLink({ href, back = false, children, ...rest }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      {...rest}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // פתיחה בלשונית חדשה
        e.preventDefault();
        router.push(href, back ? { slide: 'back' } : undefined);
      }}
    >
      {children}
    </Link>
  );
}
