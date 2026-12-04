import 'server-only';

/** F5 PHARMACY READS: role-checked database functions, called as the signed-in user. */
import { isUuid } from '@/lib/actions/form-state';
import { rpcRows } from '@/lib/supabase/rpc';

export const DRUG_FORMS = ['tablet', 'capsule', 'syrup', 'suspension', 'injection', 'infusion', 'sachet', 'inhaler', 'cream'] as const;
export type DrugForm = (typeof DRUG_FORMS)[number];

export interface DrugRow {
  id: string;
  name: string;
  generic_name: string | null;
  form: DrugForm;
  strength: string;
  base_unit: string;
  pack_size: number;
  reorder_level: number;
  is_active: boolean;
  /** Null for doctors (they see drugs, not stock: SRS 9.3). */
  stock_units: number | null;
  next_expiry: string | null;
  open_alerts: number | null;
}

/** Pharmacist, Admin (with stock); Doctor (active drugs only, no stock). */
export function listDrugs(query = '', includeInactive = false): Promise<DrugRow[]> {
  return rpcRows<DrugRow>('drug_list', { p_query: query.slice(0, 60) || null, p_include_inactive: includeInactive });
}

export interface BatchRow {
  id: string;
  batch_no: string;
  expiry_date: string;
  qty_units: number;
  is_expired: boolean;
  created_at: string;
}

export async function listBatches(drugId: string): Promise<BatchRow[]> {
  if (!isUuid(drugId)) return [];
  return rpcRows<BatchRow>('drug_batches_list', { p_drug_id: drugId });
}

export interface PharmacyQueueRow {
  prescription_id: string;
  item_id: string;
  patient_id: string;
  muna_id: string;
  full_name: string;
  prescribed_at: string;
  prescription_status: 'pending' | 'partly_dispensed';
  prescriber_name: string | null;
  drug_id: string;
  drug_name: string;
  strength: string;
  form: DrugForm;
  base_unit: string;
  dose: string;
  frequency: string;
  duration_days: number;
  quantity_units: number;
  dispensed_units: number;
  stock_units: number;
}

/** FR-5.7: Pharmacist only. */
export function getPharmacyQueue(): Promise<PharmacyQueueRow[]> {
  return rpcRows<PharmacyQueueRow>('pharmacy_queue');
}

export interface AlertRow {
  id: string;
  drug_id: string;
  drug_name: string;
  strength: string;
  form: DrugForm;
  batch_id: string | null;
  batch_no: string | null;
  expiry_date: string | null;
  type: 'low_stock' | 'expiring' | 'expired' | 'out_of_stock';
  severity: 'info' | 'warning' | 'high' | 'critical';
  status: 'open' | 'acknowledged' | 'resolved';
  note: string | null;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  created_at: string;
  updated_at: string;
}

/** FR-5.17: Pharmacist, Admin. */
export function listAlerts(includeResolved = false): Promise<AlertRow[]> {
  return rpcRows<AlertRow>('alerts_list', { p_include_resolved: includeResolved });
}
