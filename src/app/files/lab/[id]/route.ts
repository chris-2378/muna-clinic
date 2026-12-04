import { NextResponse } from 'next/server';
import { lookupLabFilePath, recordAccessDenied } from '@/lib/audit/server-events';
import { isUuid } from '@/lib/actions/form-state';
import { getSessionUser } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * GET /files/lab/<result id> (FR-4.7): opens a lab result file through a
 * 60-second signed link from the private bucket. Lab Technician and Doctor
 * only; the database checks the role again and writes the 'view' audit row.
 */
export async function GET(request: Request, ctx: RouteContext<'/files/lab/[id]'>) {
  const { id } = await ctx.params;
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL('/login', request.url));
  if (user.role !== 'lab_tech' && user.role !== 'doctor') {
    await recordAccessDenied(user.id, '/files/lab/[id]', 'lab_result');
    return NextResponse.redirect(new URL('/forbidden', request.url));
  }
  if (!isUuid(id)) return new NextResponse('Not found', { status: 404 });

  const path = await lookupLabFilePath(user.id, id);
  if (!path) return new NextResponse('Not found', { status: 404 });
  const { data, error } = await createAdminClient().storage.from('lab-results').createSignedUrl(path, 60);
  if (error || !data) return new NextResponse('Not available', { status: 503 });
  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
