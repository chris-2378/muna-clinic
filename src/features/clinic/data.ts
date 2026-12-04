import 'server-only';

/**
 * CLINICAL READS (F2 queue, F3 vitals/consultation, notifications, dashboard
 * counts). Each call runs a role-checked database function as the signed-in
 * user; the database writes the 'view' audit rows (FR-9.4).
 */
import { isUuid } from '@/lib/actions/form-state';
import { rpc, rpcRows } from '@/lib/supabase/rpc';

export const PRIORITIES = ['none', 'emergency', 'pregnant', 'elderly', 'child_under_5'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const VISIT_STATUSES = ['waiting', 'vitals_done', 'in_consultation', 'waiting_for_lab', 'done', 'no_show', 'cancelled'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export interface QueueRow {
  visit_id: string;
  patient_id: string;
  muna_id: string;
  full_name: string;
  queue_label: string;
  queue_date: string;
  priority: Priority;
  status: VisitStatus;
  created_at: string;
  called_at: string | null;
  called_by: string | null;
  called_by_name: string | null;
  has_vitals: boolean;
}

export function listQueue(): Promise<QueueRow[]> {
  return rpcRows<QueueRow>('list_queue');
}

export interface PatientVisit {
  id: string;
  visit_date: string;
  source: 'live' | 'paper';
  status: VisitStatus;
  queue_label: string | null;
  occurred_at: string;
  created_at: string;
}

export async function listPatientVisits(patientId: string): Promise<PatientVisit[]> {
  if (!isUuid(patientId)) return [];
  return rpcRows<PatientVisit>('list_patient_visits', { p_patient_id: patientId });
}

export interface Vitals {
  temp_c: number | null;
  bp_sys: number | null;
  bp_dia: number | null;
  pulse: number | null;
  resp_rate: number | null;
  weight_kg: number | null;
  spo2: number | null;
  updated_at?: string;
}

export interface VisitContext {
  visit: {
    id: string;
    status: VisitStatus;
    source: 'live' | 'paper';
    visit_date: string;
    occurred_at: string;
    queue_label: string | null;
    priority: Priority | null;
  };
  patient: {
    id: string;
    muna_id: string;
    full_name: string;
    sex: 'male' | 'female';
    date_of_birth: string;
    dob_is_estimated: boolean;
  };
  vitals: Vitals | null;
}

/** Nurse, Doctor, Admin. Writes a 'view' row. Null when missing or not allowed. */
export async function getVisitContext(visitId: string): Promise<VisitContext | null> {
  if (!isUuid(visitId)) return null;
  const { data, error } = await rpc<VisitContext>('visit_context', { p_visit_id: visitId });
  return error ? null : data;
}

export interface Diagnosis {
  code: string | null;
  text: string | null;
  label_en?: string | null;
  label_fr?: string | null;
}

export interface ConsultationData {
  consultation: {
    id: string;
    symptoms: string;
    notes: string;
    status: 'draft' | 'final';
    doctor_id: string;
    doctor_name: string | null;
    updated_at: string;
  } | null;
  diagnoses: Diagnosis[];
  can_edit: boolean;
  versions: number;
}

export async function getConsultation(visitId: string): Promise<ConsultationData | null> {
  if (!isUuid(visitId)) return null;
  const { data, error } = await rpc<ConsultationData>('consultation_get', { p_visit_id: visitId });
  return error ? null : data;
}

export interface IcdCode {
  code: string;
  label_en: string;
  label_fr: string;
}

export function searchIcd10(query: string): Promise<IcdCode[]> {
  return rpcRows<IcdCode>('icd10_search', { p_query: query.slice(0, 60) });
}

export interface ClinicalSummary {
  visits: {
    id: string;
    visit_date: string;
    status: VisitStatus;
    source: 'live' | 'paper';
    occurred_at: string;
    diagnoses: Diagnosis[] | null;
    vitals: Vitals | null;
  }[];
  labs: {
    id: string;
    visit_id: string;
    status: 'requested' | 'sample_taken' | 'result_ready' | 'reviewed' | 'cancelled';
    priority: 'normal' | 'urgent';
    created_at: string;
    name_en: string;
    name_fr: string;
    unit: string | null;
    result_id: string | null;
    value: string | null;
    is_abnormal: boolean | null;
    result_at: string | null;
    has_file: boolean | null;
    reviewed_at: string | null;
  }[];
  prescriptions: {
    id: string;
    visit_id: string;
    status: 'pending' | 'partly_dispensed' | 'dispensed' | 'cancelled';
    created_at: string;
    items: {
      drug: string;
      strength: string;
      form: string;
      dose: string;
      frequency: string;
      duration_days: number;
      quantity_units: number;
      dispensed_units: number;
      base_unit: string;
    }[] | null;
  }[];
}

/** Doctor only (FR-3.3). Writes one 'view' row. */
export async function getClinicalSummary(patientId: string): Promise<ClinicalSummary | null> {
  if (!isUuid(patientId)) return null;
  const { data, error } = await rpc<ClinicalSummary>('patient_clinical_summary', { p_patient_id: patientId });
  return error ? null : data;
}

export interface NotificationRow {
  id: string;
  kind: 'lab_result' | 'lab_abnormal' | 'lab_corrected';
  created_at: string;
  read_at: string | null;
  patient_id: string | null;
  muna_id: string | null;
  full_name: string | null;
  lab_request_id: string | null;
  visit_id: string | null;
  test_name_en: string | null;
  test_name_fr: string | null;
}

export function listMyNotifications(): Promise<NotificationRow[]> {
  return rpcRows<NotificationRow>('my_notifications');
}

export type DashboardCounts = Partial<
  Record<
    | 'queue_waiting'
    | 'queue_ready'
    | 'queue_total'
    | 'unread_notifications'
    | 'lab_open'
    | 'lab_urgent'
    | 'alerts_open'
    | 'alerts_critical'
    | 'rx_pending'
    | 'downtime_backlog',
    number
  >
>;

export async function getDashboardCounts(): Promise<DashboardCounts> {
  const { data, error } = await rpc<DashboardCounts>('dashboard_counts');
  return error || !data ? {} : data;
}
