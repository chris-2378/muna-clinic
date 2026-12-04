'use server';

/**
 * F5 PHARMACY WRITES. Inputs re-validated here; the database checks the role
 * (FR-9.3), keeps stock correct in one transaction (FEFO, never below zero,
 * never from an expired batch), refreshes the alerts and audits (FR-9.4).
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/features/auth/session';
import { formError, fromDb, int, text, uuid } from '@/lib/actions/form-state';
import type { FormState } from '@/lib/actions/form-state';
import { isValidIsoDate } from '@/lib/dates';
import { rpc } from '@/lib/supabase/rpc';
import { DRUG_FORMS } from './data';

/** FR-5.8 - FR-5.10. */
export async function dispenseAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const itemId = uuid(fd, 'item_id');
  const qty = int(fd, 'qty_units');
  if (!itemId) return formError('validation');
  if (qty === undefined || qty < 1) return formError('quantity');
  const { data, error } = await rpc<{ dispensed: number; short: number; status: string }>('dispense', {
    p_item_id: itemId,
    p_qty_units: qty,
  });
  if (error || !data) return fromDb(error);
  revalidatePath('/pharmacy');
  if (data.status === 'insufficient') return { status: 'error', code: 'outOfStock' };
  if (data.status === 'partial') {
    return { status: 'ok', key: 'pharmacy.partial', values: { done: data.dispensed, short: data.short } };
  }
  return { status: 'ok', key: 'pharmacy.dispensed', values: { done: data.dispensed } };
}

/** FR-5.1: add (no id) or edit a drug. */
export async function saveDrugAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'id') ?? null;
  const name = text(fd, 'name');
  const generic = text(fd, 'generic_name');
  const form = text(fd, 'form');
  const strength = text(fd, 'strength');
  const baseUnit = text(fd, 'base_unit');
  const packSize = int(fd, 'pack_size');
  const reorder = int(fd, 'reorder_level');
  const active = id ? fd.get('is_active') === 'on' : true;
  if (
    name === '' ||
    name.length > 120 ||
    generic.length > 120 ||
    !(DRUG_FORMS as readonly string[]).includes(form) ||
    strength === '' ||
    strength.length > 60 ||
    baseUnit === '' ||
    baseUnit.length > 30 ||
    packSize === undefined ||
    packSize < 1 ||
    packSize > 100000 ||
    reorder === undefined ||
    reorder < 0
  ) {
    return formError('drug');
  }
  const { data, error } = await rpc<string>('drug_save', {
    p_id: id,
    p_name: name,
    p_generic_name: generic,
    p_form: form,
    p_strength: strength,
    p_base_unit: baseUnit,
    p_pack_size: packSize,
    p_reorder_level: reorder,
    p_is_active: active,
  });
  if (error || !data) return fromDb(error);
  revalidatePath('/pharmacy/drugs');
  if (!id) redirect(`/pharmacy/drugs/${data}`);
  revalidatePath(`/pharmacy/drugs/${data}`);
  return { status: 'ok', key: 'drugs.saved' };
}

/** FR-5.3, W22, W23: boxes in, base units stored. */
export async function receiveStockAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const drugId = uuid(fd, 'drug_id');
  const batchNo = text(fd, 'batch_no');
  const expiry = text(fd, 'expiry_date');
  const boxes = int(fd, 'boxes');
  if (!drugId) return formError('validation');
  if (batchNo === '' || batchNo.length > 60) return formError('batch_no');
  if (!isValidIsoDate(expiry)) return formError('expiry_date');
  if (boxes === undefined || boxes < 1 || boxes > 100000) return formError('boxes');
  const { data, error } = await rpc<{ units: number }>('stock_receive', {
    p_drug_id: drugId,
    p_batch_no: batchNo,
    p_expiry_date: expiry,
    p_boxes: boxes,
  });
  if (error || !data) return fromDb(error);
  revalidatePath(`/pharmacy/drugs/${drugId}`);
  revalidatePath('/pharmacy/drugs');
  return { status: 'ok', key: 'drugs.received', values: { units: data.units } };
}

/** W21: remove the expired units of a batch. */
export async function disposeExpiredAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const batchId = uuid(fd, 'batch_id');
  const drugId = uuid(fd, 'drug_id');
  if (!batchId) return formError('validation');
  const { data, error } = await rpc<number>('stock_dispose_expired', { p_batch_id: batchId });
  if (error) return fromDb(error);
  if (drugId) revalidatePath(`/pharmacy/drugs/${drugId}`);
  return { status: 'ok', key: 'drugs.disposed', values: { units: data ?? 0 } };
}

/** FR-5.20: acknowledge with a note. */
export async function acknowledgeAlertAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, 'alert_id');
  const note = text(fd, 'note');
  if (!id) return formError('validation');
  if (note === '' || note.length > 500) return formError('note');
  const { error } = await rpc('alert_acknowledge', { p_alert_id: id, p_note: note });
  if (error) return fromDb(error);
  revalidatePath('/pharmacy/alerts');
  return { status: 'ok', key: 'alerts.acknowledged' };
}

/** FR-5.16: run the daily check now. */
export async function refreshAlertsAction(): Promise<FormState> {
  await requireUser();
  const { error } = await rpc('pharmacy_refresh_alerts');
  if (error) return fromDb(error);
  revalidatePath('/pharmacy/alerts');
  return { status: 'ok', key: 'alerts.refreshed' };
}
