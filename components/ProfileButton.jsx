'use client';

// כפתור הפרופיל – עיגול עם התמונה (או האות הראשונה של השם), בצד ימין למעלה בכל המסכים
import { useEffect, useState } from 'react';
import { useRouter } from '../lib/slideRouter';
import { loadProfile } from '../lib/profile';
import { thumb } from '../lib/img';
import Icon from './Icon';

export default function ProfileButton({ size = 40, style }) {
  const router = useRouter();
  const [me, setMe] = useState(null);
  useEffect(() => setMe(loadProfile()), []);
  const initial = (me?.name || me?.username || '').trim().slice(0, 1);
  return (
    <button
      type="button"
      className="thv-hit"
      onClick={() => router.push('/profile')}
      aria-label="הפרופיל שלי"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: '2px solid #fff',
        background: me?.avatar ? `#FFF4EA url(${thumb(me.avatar, 256)}) center/cover no-repeat` : '#FFF4EA',
        color: '#B4561B',
        fontWeight: 800,
        fontSize: size * 0.42,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        cursor: 'pointer',
        boxShadow: '0 2px 8px rgba(31,42,51,.18)',
        flex: '0 0 auto',
        fontFamily: '"Rubik", system-ui, sans-serif',
        ...style,
      }}
    >
      {me?.avatar ? null : initial || <Icon name="users" size={size * 0.45} />}
    </button>
  );
}
