import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TableColumn<Row> {
  id: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  /** Render this column's cells as <th scope="row"> (e.g. the patient name). */
  isRowHeader?: boolean;
  /** IBM Plex Mono: Muna IDs, phone numbers, quantities, dates. */
  mono?: boolean;
  className?: string;
}

export interface TableProps<Row> {
  /** Translated caption: read by screen readers, and the label of the scroll region. */
  caption: string;
  captionVisible?: boolean;
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => string;
  /** Highlights a row in mint (e.g. the patient currently open). */
  isRowSelected?: (row: Row) => boolean;
  /** Shown in place of rows when there are none (translated text or an EmptyState). */
  emptyState?: ReactNode;
  className?: string;
}

/**
 * Data table: mist header, white rows, mint on hover/selection, 15px text.
 * On narrow tablets (768px portrait) it scrolls sideways inside a focusable
 * region, so keyboard users can scroll it too. Put links/buttons inside cells
 * rather than making whole rows clickable.
 */
export function Table<Row>({
  caption,
  captionVisible = false,
  columns,
  rows,
  getRowKey,
  isRowSelected,
  emptyState,
  className,
}: TableProps<Row>) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className={cn('overflow-x-auto rounded-2xl border border-line bg-white', className)}
    >
      <table className="w-full border-collapse text-left text-[15px] text-ink">
        <caption className={captionVisible ? 'px-4 py-3 text-left text-base font-semibold' : 'sr-only'}>
          {caption}
        </caption>
        <thead className="bg-mist">
          <tr>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn('whitespace-nowrap border-b border-line px-4 py-3 font-semibold', column.className)}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && emptyState !== undefined ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-ink-muted">
                {emptyState}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={getRowKey(row)}
                className={cn(
                  'border-b border-line transition-colors duration-100 last:border-b-0 hover:bg-mint',
                  isRowSelected?.(row) && 'bg-mint',
                )}
              >
                {columns.map((column) => {
                  const cellClass = cn('px-4 py-3 align-middle', column.mono && 'font-mono', column.className);
                  return column.isRowHeader ? (
                    <th key={column.id} scope="row" className={cn(cellClass, 'font-semibold')}>
                      {column.cell(row)}
                    </th>
                  ) : (
                    <td key={column.id} className={cellClass}>
                      {column.cell(row)}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
