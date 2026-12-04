'use client';

import { Printer } from 'lucide-react';
import { Button, ICON_STROKE } from '@/components/ui';

export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" variant="secondary" onClick={() => window.print()}>
      <Printer aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
      {label}
    </Button>
  );
}
