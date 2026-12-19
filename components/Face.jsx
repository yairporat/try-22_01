'use client';

// העיגול של משתתף: תמונת הפרופיל שלו, ובלי תמונה – האות הראשונה של השם על רקע כתום
import { thumb } from '../lib/img';
import { avatarFace } from '../lib/avatars';

export default function Face({ avatar, name = '', style = {}, title }) {
  const src = avatarFace(avatar);
  const base = { borderRadius: '50%', flex: '0 0 auto', boxSizing: 'border-box', ...style };
  if (src) return <img src={thumb(src, 1080)} alt="" title={title} style={{ ...base, objectFit: 'cover' }} />;
  const size = parseInt(style.width, 10) || 32;
  return (
    <span
      title={title}
      aria-hidden="true"
      style={{ ...base, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#E8782A', color: '#3B1C05', fontWeight: 900, fontSize: Math.round(size * 0.45), lineHeight: 1 }}
    >
      {(name || '?').trim().charAt(0)}
    </span>
  );
}
