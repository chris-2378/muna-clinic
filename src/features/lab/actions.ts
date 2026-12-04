'use server';

/**
 * F4 LAB WRITES (Lab Technician; cancel also Doctor). Result files (FR-4.7)
 * go to the PRIVATE bucket "lab-results": the server checks the role, checks
 * the file type by its first bytes, uploads with the secret key, then saves
 * the result through the database function (which checks the role again and
 * audits). If saving fails, the uploaded file is removed again.
 */
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getCurrentUser, requireUser } from '@/features/auth/session';
import { formError, fromDb, text, uuid } from '@/lib/actions/form-state';
import type { FormState } from '@/lib/actions/form-state';
import { createAdminClient } from '@/lib/supabase/admin';
import { rpc } from '@/lib/supabase/rpc';

const BUCKET = 'lab-results';
const MAX_FILE_BYTES = 5 * 1024 * 1024;

type FileKind = { ext: 'jpg' | 'png' | 'pdf'; mime: string };

function sniff(bytes: Uint8Array): FileKind | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return { ext: 'pdf', mime: 'application/pdf' };
  return null;
}

/** Uploads the optional file. Returns undefined (no file), the path, or an error code. */
async function uploadFile(fd: FormData, requestId: string): Promise<{ path?: string; error?: string }> {
  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0) return {};
  if (file.size > MAX_FILE_BYTES) return { error: 'fileTooLarge' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return { error: 'fileType' };

  const user = await getCurrentUser();
  if (user?.role !== 'lab_tech') return { error: 'forbidden' };

  const path = `${requestId}/${randomUUID()}.${kind.ext}`;
  const admin = createAdminClient();
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: kind.mime, upsert: false });
  if (error) {
    console.error('[lab] upload failed');
    return { error: 'unknown' };
  }
  return { path };
}

async function removeFile(path: string | undefined): Promise<void> {
  if (!path) return;
  await createAdminClient().storage.from(BUCKET).remove([path]);
}

export async function markSampleAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'request_id');
  if (!id) return formError('validation');
  const { error } = await rpc('lab_mark_sample', { p_request_id: id });
  if (error) return fromDb(error);
  revalidatePath('/lab');
  return { status: 'ok', key: 'lab.sampleSaved' };
}

/** FR-4.4, FR-4.5, FR-4.7. */
export async function enterResultAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'request_id');
  const value = text(fd, 'value');
  if (!id) return formError('validation');
  if (value === '' || value.length > 2000) return formError('value');
  const upload = await uploadFile(fd, id);
  if (upload.error) return formError(upload.error);

  const { data, error } = await rpc<{ is_abnormal: boolean }>('lab_enter_result', {
    p_request_id: id,
    p_value: value,
    p_file_path: upload.path ?? null,
  });
  if (error) {
    await removeFile(upload.path);
    return fromDb(error);
  }
  revalidatePath('/lab');
  return { status: 'ok', key: data?.is_abnormal ? 'lab.savedAbnormal' : 'lab.saved' };
}

/** FR-4.6, W15: the old value is kept; a reason is required. */
export async function correctResultAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'request_id');
  const value = text(fd, 'value');
  const reason = text(fd, 'reason');
  if (!id) return formError('validation');
  if (value === '' || value.length > 2000) return formError('value');
  if (reason === '' || reason.length > 300) return formError('reason');
  const upload = await uploadFile(fd, id);
  if (upload.error) return formError(upload.error);

  const { error } = await rpc('lab_correct_result', {
    p_request_id: id,
    p_value: value,
    p_reason: reason,
    p_file_path: upload.path ?? null,
  });
  if (error) {
    await removeFile(upload.path);
    return fromDb(error);
  }
  revalidatePath('/lab');
  return { status: 'ok', key: 'lab.corrected' };
}

/** FR-4.3, W18. Lab Technician or Doctor. */
export async function cancelLabRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'request_id');
  const reason = text(fd, 'reason');
  const visitId = uuid(fd, 'visit_id');
  if (!id) return formError('validation');
  if (reason === '' || reason.length > 300) return formError('reason');
  const { error } = await rpc('lab_cancel', { p_request_id: id, p_reason: reason });
  if (error) return fromDb(error);
  revalidatePath('/lab');
  if (visitId) revalidatePath(`/visits/${visitId}/consultation`);
  return { status: 'ok', key: 'lab.cancelled' };
}
