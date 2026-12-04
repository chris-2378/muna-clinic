'use client';

/**
 * Labelled fields for ActionForm, usable from Server Components (FormField
 * takes a render function, which cannot cross the server/client boundary).
 */
import type { ComponentPropsWithoutRef } from 'react';
import { FormField, Input, Select } from '@/components/ui';
import type { SelectOption } from '@/components/ui';
import { fieldClasses } from '@/components/ui/Input';
import { cn } from '@/lib/cn';

type Common = { label: string; hint?: string; required?: boolean; optionalText?: string; className?: string };

export function TextField({
  label,
  hint,
  required,
  optionalText,
  className,
  mono,
  ...input
}: Common & { mono?: boolean } & Omit<ComponentPropsWithoutRef<'input'>, 'className'>) {
  return (
    <FormField label={label} hint={hint} required={required} optionalText={optionalText} className={className}>
      {(field) => <Input {...field} {...input} required={required} mono={mono} />}
    </FormField>
  );
}

export function SelectField({
  label,
  hint,
  required,
  optionalText,
  className,
  options,
  placeholder,
  ...select
}: Common & { options: readonly SelectOption[]; placeholder?: string } & Omit<
    ComponentPropsWithoutRef<'select'>,
    'className' | 'children'
  >) {
  return (
    <FormField label={label} hint={hint} required={required} optionalText={optionalText} className={className}>
      {(field) => <Select {...field} {...select} options={options} placeholder={placeholder} required={required} />}
    </FormField>
  );
}

export function TextAreaField({
  label,
  hint,
  required,
  optionalText,
  className,
  ...area
}: Common & Omit<ComponentPropsWithoutRef<'textarea'>, 'className'>) {
  return (
    <FormField label={label} hint={hint} required={required} optionalText={optionalText} className={className}>
      {(field) => <textarea {...field} {...area} required={required} className={cn(fieldClasses(false), 'min-h-28 py-3')} />}
    </FormField>
  );
}

export function CheckboxField({ label, className, ...input }: { label: string; className?: string } & Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'className'>) {
  return (
    <label className={cn('flex min-h-11 cursor-pointer items-center gap-3 text-ink', className)}>
      <input type="checkbox" {...input} className="h-5 w-5 shrink-0 accent-forest" />
      <span>{label}</span>
    </label>
  );
}
