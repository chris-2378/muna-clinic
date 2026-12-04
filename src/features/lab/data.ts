import 'server-only';

/** F4 LAB READS: role-checked database functions, called as the signed-in user. */
import { rpcRows } from '@/lib/supabase/rpc';

export interface LabTest {
  id: string;
  code: string;
  name_en: string;
  name_fr: string;
  result_type: 'numeric' | 'pos_neg' | 'text';
  unit: string | null;
  normal_min: number | null;
  normal_max: number | null;
  normal_value: 'positive' | 'negative' | null;
}

/** Doctor, Lab Technician, Admin. */
export function listLabTests(): Promise<LabTest[]> {
  return rpcRows<LabTest>('lab_tests_list');
}

export interface WorklistRow {
  request_id: string;
  patient_id: string;
  muna_id: string;
  full_name: string;
  test_name_en: string;
  test_name_fr: string;
  result_type: 'numeric' | 'pos_neg' | 'text';
  unit: string | null;
  normal_min: number | null;
  normal_max: number | null;
  priority: 'normal' | 'urgent';
  status: 'requested' | 'sample_taken' | 'result_ready' | 'reviewed';
  created_at: string;
  sample_taken_at: string | null;
  result_id: string | null;
  result_value: string | null;
  is_abnormal: boolean | null;
  has_file: boolean | null;
}

/** FR-4.2: Lab Technician only. Urgent first, then oldest. */
export function getLabWorklist(): Promise<WorklistRow[]> {
  return rpcRows<WorklistRow>('lab_worklist');
}
