import { getTranslations } from 'next-intl/server';
import { SelectField, TextField } from '@/components/forms/Fields';
import { DRUG_FORMS } from './data';
import type { DrugRow } from './data';

/** FR-5.1 drug fields, shared by "Add drug" and the drug page. */
export async function DrugFields({ drug }: { drug?: DrugRow }) {
  const t = await getTranslations();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label={t('drugs.name')} name="name" defaultValue={drug?.name} maxLength={120} required />
      <TextField label={t('drugs.generic')} name="generic_name" defaultValue={drug?.generic_name ?? ''} maxLength={120} optionalText={t('common.optional')} />
      <SelectField
        label={t('drugs.form')}
        name="form"
        defaultValue={drug?.form ?? 'tablet'}
        options={DRUG_FORMS.map((f) => ({ value: f, label: t(`drugForm.${f}`) }))}
        required
      />
      <TextField label={t('drugs.strength')} name="strength" defaultValue={drug?.strength} maxLength={60} placeholder="500 mg" required />
      <TextField label={t('drugs.baseUnit')} name="base_unit" defaultValue={drug?.base_unit} maxLength={30} placeholder="tablet" required />
      <TextField label={t('drugs.packSize')} hint={t('drugs.packSizeHint')} name="pack_size" defaultValue={drug ? String(drug.pack_size) : ''} inputMode="numeric" mono required />
      <TextField label={t('drugs.reorderLevel')} hint={t('drugs.reorderHint')} name="reorder_level" defaultValue={drug ? String(drug.reorder_level) : '0'} inputMode="numeric" mono required />
    </div>
  );
}
