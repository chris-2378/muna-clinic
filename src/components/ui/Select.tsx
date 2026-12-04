import { ChevronDown } from 'lucide-react';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';
import { ICON_STROKE } from './icons';
import { fieldClasses, isAriaInvalid } from './Input';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<ComponentPropsWithRef<'select'>, 'children'> {
  options: readonly SelectOption[];
  /** Translated text for the empty first option, e.g. "Select sex". */
  placeholder?: string;
  invalid?: boolean;
}

/**
 * Native <select>: the most reliable choice on Android tablets (system picker,
 * screen readers and keyboard all work for free). Use inside FormField.
 */
export function Select({ options, placeholder, invalid, className, ...props }: SelectProps) {
  const isInvalid = invalid ?? isAriaInvalid(props['aria-invalid']);
  return (
    <div className="relative">
      <select
        aria-invalid={isInvalid || undefined}
        className={cn(fieldClasses(isInvalid), 'appearance-none pr-11', className)}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        strokeWidth={ICON_STROKE}
        className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-forest"
      />
    </div>
  );
}
