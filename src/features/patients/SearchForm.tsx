'use client';

/**
 * Search box for /patients (FR-1.4). The query goes in the URL (?q=), so Back
 * from a patient record returns to the same results. The search itself runs on
 * the server (searchPatients in data.ts).
 */
import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { FormEvent } from 'react';
import { Button, FormField, ICON_STROKE, Input } from '@/components/ui';

const SEARCH_ID = 'patient-search';
const MIN_LENGTH = 2;

export function SearchForm({ initialQuery }: { initialQuery: string }) {
  const t = useTranslations('patients.search');
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [tooShort, setTooShort] = useState(false);
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = query.trim();
    if (q.length < MIN_LENGTH) {
      setTooShort(true);
      document.getElementById(SEARCH_ID)?.focus();
      return;
    }
    setTooShort(false);
    startTransition(() => {
      router.push(`/patients?q=${encodeURIComponent(q)}`);
    });
  };

  return (
    <form role="search" onSubmit={submit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <FormField
        id={SEARCH_ID}
        label={t('label')}
        hint={t('hint')}
        error={tooShort ? t('tooShort') : undefined}
        className="flex-1"
      >
        {(field) => (
          <Input
            {...field}
            type="search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('placeholder')}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
        )}
      </FormField>
      {/* Lines the button up with the input under the label and hint */}
      <Button type="submit" size="lg" loading={pending} className="sm:mt-[3.75rem]">
        {!pending && <Search aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />}
        {t('submit')}
      </Button>
    </form>
  );
}
