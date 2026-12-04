'use server';

/**
 * CLINICAL WRITES (F2 queue, F3 vitals/consultation, F4 lab requests, F5
 * prescribing). Each action re-validates its input, then calls a database
 * function as the signed-in user; the database checks the role again
 * (FR-9.3), applies the workflow rules and writes the audit rows (FR-9.4).
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/features/auth/session';
import {
  decimal,
  formError,
  fromDb,
  int,
  isUuid,
  text,
  uuid,
} from '@/lib/actions/form-state';
import type { FormState } from '@/lib/actions/form-state';
import { rpc } from '@/lib/supabase/rpc';
import { PRIORITIES } from './data';

const isPriority = (v: string): boolean => (PRIORITIES as readonly string[]).includes(v);

/* ---------- F2 queue ---------- */

/** FR-2.1: Receptionist/Admin adds a patient to today's queue. */
export async function addToQueueAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const patientId = uuid(fd, 'patient_id');
  const priority = text(fd, 'priority') || 'none';
  if (!patientId || !isPriority(priority)) return formError('validation');
  const { data, error } = await rpc<{ status: 'added' | 'already'; label: string }>('queue_add', {
    p_patient_id: patientId,
    p_priority: priority,
  });
  if (error || !data) return fromDb(error);
  revalidatePath('/queue');
  revalidatePath(`/patients/${patientId}`);
  return {
    status: 'ok',
    key: data.status === 'already' ? 'queue.alreadyInQueue' : 'queue.added',
    values: { label: data.label },
  };
}

/** FR-2.2: Receptionist, Nurse or Admin marks a priority. */
export async function setPriorityAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const visitId = uuid(fd, 'visit_id');
  const priority = text(fd, 'priority');
  if (!visitId || !isPriority(priority)) return formError('validation');
  const { error } = await rpc('queue_set_priority', { p_visit_id: visitId, p_priority: priority });
  if (error) return fromDb(error);
  revalidatePath('/queue');
  return { status: 'ok', key: 'queue.prioritySaved' };
}

/** FR-2.3, W8: no-show / cancelled; doctor: done, back to consultation. */
export async function setVisitStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const visitId = uuid(fd, 'visit_id');
  const status = text(fd, 'status');
  if (!visitId || !['no_show', 'cancelled', 'done', 'in_consultation'].includes(status)) return formError('validation');
  const { error } = await rpc('visit_set_status', { p_visit_id: visitId, p_status: status });
  if (error) return fromDb(error);
  revalidatePath('/queue');
  if (status === 'in_consultation') redirect(`/visits/${visitId}/consultation`);
  return { status: 'ok', key: 'queue.statusSaved' };
}

/** FR-2.4, W10: the doctor takes the next patient and opens the consultation. */
export async function callNextAction(): Promise<FormState> {
  await requireUser();
  const { data, error } = await rpc<string | null>('queue_call_next');
  if (error) return fromDb(error);
  if (!data) return { status: 'ok', key: 'queue.noneReady' };
  revalidatePath('/queue');
  redirect(`/visits/${data}/consultation`);
}

/* ---------- F3 vitals ---------- */

const VITAL_FIELDS = ['temp_c', 'bp_sys', 'bp_dia', 'pulse', 'resp_rate', 'weight_kg', 'spo2'] as const;

/** FR-3.1: Nurse records vital signs; the visit moves to "Vitals done". */
export async function recordVitalsAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const visitId = uuid(fd, 'visit_id');
  if (!visitId) return formError('validation');
  const values: Record<string, number | null> = {};
  for (const field of VITAL_FIELDS) {
    const raw = text(fd, field);
    if (raw === '') {
      values[field] = null;
      continue;
    }
    const n = field === 'temp_c' || field === 'weight_kg' ? decimal(fd, field) : int(fd, field);
    if (n === undefined) return formError('vitals_range');
    values[field] = n;
  }
  if (Object.values(values).every((v) => v === null)) return formError('vitals');
  if ((values.bp_sys === null) !== (values.bp_dia === null)) return formError('vitals_range');

  const { error } = await rpc('record_vitals', {
    p_visit_id: visitId,
    p_temp_c: values.temp_c,
    p_bp_sys: values.bp_sys,
    p_bp_dia: values.bp_dia,
    p_pulse: values.pulse,
    p_resp_rate: values.resp_rate,
    p_weight_kg: values.weight_kg,
    p_spo2: values.spo2,
  });
  if (error) return fromDb(error);
  revalidatePath('/queue');
  redirect('/queue?saved=vitals');
}

/* ---------- F3 consultation ---------- */

export interface ConsultationInput {
  visitId: string;
  symptoms: string;
  notes: string;
  diagnoses: { code: string | null; text: string | null }[];
  finalize: boolean;
  outcome: 'done' | 'waiting_for_lab' | null;
  /** First save of a new note: re-render the page so prescribing appears. */
  refresh?: boolean;
}

/** FR-3.2, FR-3.5, FR-3.6: save the draft (autosave) or the final note. */
export async function saveConsultationAction(input: ConsultationInput): Promise<FormState> {
  await requireUser();
  if (!input || !isUuid(input.visitId)) return formError('validation');
  const symptoms = typeof input.symptoms === 'string' ? input.symptoms.slice(0, 5000) : '';
  const notes = typeof input.notes === 'string' ? input.notes.slice(0, 10000) : '';
  if (!Array.isArray(input.diagnoses) || input.diagnoses.length > 10) return formError('diagnoses');
  const diagnoses = input.diagnoses
    .map((d) => ({
      code: typeof d?.code === 'string' && d.code.trim() !== '' ? d.code.trim().slice(0, 10) : null,
      text: typeof d?.text === 'string' && d.text.trim() !== '' ? d.text.trim().slice(0, 300) : null,
    }))
    .filter((d) => d.code !== null || d.text !== null);
  const outcome = input.finalize ? input.outcome : null;
  if (input.finalize && outcome !== 'done' && outcome !== 'waiting_for_lab') return formError('outcome');

  const { error } = await rpc('consultation_save', {
    p_visit_id: input.visitId,
    p_symptoms: symptoms,
    p_notes: notes,
    p_diagnoses: diagnoses,
    p_finalize: input.finalize === true,
    p_outcome: outcome,
  });
  if (error) return fromDb(error);
  // Re-render only when needed: every render writes 'view' audit rows.
  if (input.refresh || input.finalize) revalidatePath(`/visits/${input.visitId}/consultation`);
  if (input.finalize) {
    revalidatePath('/queue');
    return { status: 'ok', key: outcome === 'done' ? 'consultation.finishedDone' : 'consultation.finishedLab' };
  }
  return { status: 'ok', key: 'consultation.draftSaved' };
}

/** FR-4.1: Doctor requests lab tests for the visit. */
export async function requestLabTestsAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const visitId = uuid(fd, 'visit_id');
  const priority = text(fd, 'priority') || 'normal';
  const tests = fd.getAll('test_id').filter((v): v is string => typeof v === 'string' && isUuid(v));
  if (!visitId || !['normal', 'urgent'].includes(priority)) return formError('validation');
  if (tests.length === 0 || tests.length > 20) return formError('tests');
  const { data, error } = await rpc<number>('lab_request_tests', {
    p_visit_id: visitId,
    p_test_ids: tests,
    p_priority: priority,
  });
  if (error) return fromDb(error);
  revalidatePath(`/visits/${visitId}/consultation`);
  return { status: 'ok', key: 'consultation.labRequested', values: { count: data ?? tests.length } };
}

/** FR-4.3: Doctor marks a lab result as reviewed. */
export async function reviewLabResultAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const requestId = uuid(fd, 'request_id');
  const visitId = uuid(fd, 'visit_id');
  if (!requestId) return formError('validation');
  const { error } = await rpc('lab_mark_reviewed', { p_request_id: requestId });
  if (error) return fromDb(error);
  if (visitId) revalidatePath(`/visits/${visitId}/consultation`);
  revalidatePath('/dashboard');
  return { status: 'ok', key: 'consultation.reviewed' };
}

export interface PrescriptionItemInput {
  drugId: string;
  dose: string;
  frequency: string;
  durationDays: number;
  quantityUnits: number;
}

/** FR-5.6: Doctor prescribes from the drug library. */
export async function prescribeAction(visitId: string, items: PrescriptionItemInput[]): Promise<FormState> {
  await requireUser();
  if (!isUuid(visitId) || !Array.isArray(items) || items.length === 0 || items.length > 20) return formError('items');
  const clean = [];
  for (const item of items) {
    const dose = typeof item?.dose === 'string' ? item.dose.trim() : '';
    const frequency = typeof item?.frequency === 'string' ? item.frequency.trim() : '';
    const duration = Number(item?.durationDays);
    const quantity = Number(item?.quantityUnits);
    if (
      !isUuid(item?.drugId) ||
      dose === '' ||
      dose.length > 60 ||
      frequency === '' ||
      frequency.length > 60 ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 365 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100000
    ) {
      return formError('items');
    }
    clean.push({ drug_id: item.drugId, dose, frequency, duration_days: duration, quantity_units: quantity });
  }
  const { error } = await rpc('prescribe', { p_visit_id: visitId, p_items: clean });
  if (error) return fromDb(error);
  revalidatePath(`/visits/${visitId}/consultation`);
  return { status: 'ok', key: 'consultation.prescribed' };
}

/** FR-5.11: cancel a prescription before anything is dispensed. */
export async function cancelPrescriptionAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'prescription_id');
  const visitId = uuid(fd, 'visit_id');
  if (!id) return formError('validation');
  const { error } = await rpc('prescription_cancel', { p_prescription_id: id });
  if (error) return fromDb(error);
  if (visitId) revalidatePath(`/visits/${visitId}/consultation`);
  revalidatePath('/pharmacy');
  return { status: 'ok', key: 'pharmacy.cancelled' };
}

/** Marks one of my notifications as read. */
export async function markNotificationReadAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'id');
  if (!id) return formError('validation');
  const { error } = await rpc('notification_mark_read', { p_id: id });
  if (error) return fromDb(error);
  revalidatePath('/dashboard');
  return { status: 'ok' };
}
