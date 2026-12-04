'use server';

/**
 * PB PAPER CATCH-UP WRITES. The database checks the role, keeps each paper
 * visit inside its session's time window (W27), warns about duplicates (W26)
 * and only closes a session when every form is entered (PB-5).
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/features/auth/session';
import { clinicDateTime, formError, fromDb, int, uuid } from '@/lib/actions/form-state';
import type { FormState } from '@/lib/actions/form-state';
import { rpc } from '@/lib/supabase/rpc';

/** PB-2: log the outage (start, end, forms used). */
export async function createDowntimeAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const started = clinicDateTime(fd, 'started_at');
  const ended = clinicDateTime(fd, 'ended_at');
  const forms = int(fd, 'forms_used');
  if (!started || !ended || ended < started) return formError('times');
  if (forms === undefined || forms < 1 || forms > 10000) return formError('forms_used');
  const { data, error } = await rpc<string>('downtime_create', {
    p_started_at: started,
    p_ended_at: ended,
    p_forms_used: forms,
  });
  if (error || !data) return fromDb(error);
  revalidatePath('/downtime');
  redirect(`/downtime/${data}`);
}

/** PB-3, PB-4: one paper form becomes a visit with its original time. */
export async function enterPaperVisitAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const sessionId = uuid(fd, 'session_id');
  const patientId = uuid(fd, 'patient_id');
  const occurred = clinicDateTime(fd, 'occurred_at');
  const confirm = fd.get('confirm_duplicate') === 'on';
  if (!sessionId || !patientId) return formError('validation');
  if (!occurred) return formError('occurred_at');
  const { data, error } = await rpc<{ status: 'created' | 'duplicate'; visit_id?: string }>('downtime_enter_visit', {
    p_session_id: sessionId,
    p_patient_id: patientId,
    p_occurred_at: occurred,
    p_confirm_duplicate: confirm,
  });
  if (error || !data) return fromDb(error);
  if (data.status === 'duplicate') return { status: 'error', code: 'paperDuplicate' };
  revalidatePath(`/downtime/${sessionId}`);
  revalidatePath('/downtime');
  return {
    status: 'ok',
    key: 'downtime.entered',
    data: { visit_id: data.visit_id ?? null },
  };
}

/** PB-5: close when the backlog is zero. */
export async function closeDowntimeAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const sessionId = uuid(fd, 'session_id');
  if (!sessionId) return formError('validation');
  const { error } = await rpc('downtime_close', { p_session_id: sessionId });
  if (error) return fromDb(error);
  revalidatePath('/downtime');
  revalidatePath(`/downtime/${sessionId}`);
  return { status: 'ok', key: 'downtime.closed' };
}
