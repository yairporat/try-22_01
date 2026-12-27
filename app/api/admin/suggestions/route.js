// למנהל: המקומות שמטיילים הציעו. POST { email, id, status: 'added' | 'no' | 'new', placeId? }
import { requireAdmin } from '../../../../lib/admin';
import { safeError } from '../../../../lib/db';
import { allSuggestions, markSuggestion } from '../../../../lib/suggestServer';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    return Response.json({ list: await allSuggestions() });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 500 });
  }
}

export async function POST(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const b = await request.json();
    await markSuggestion(String(b.email || '').toLowerCase(), String(b.id || ''), b.status, String(b.placeId || '').slice(0, 80));
    return Response.json({ list: await allSuggestions() });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 400 });
  }
}
