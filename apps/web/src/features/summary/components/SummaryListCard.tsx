import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';

export interface SummaryRow {
  id: string;
  title: ReactNode;
  detail?: ReactNode;
  date?: string;
}

/** The name of one part of the summary, with the way to all of it beside it. */
export function SummaryCard({
  title,
  to,
  linkLabel,
  wide = false,
  children,
}: {
  title: string;
  to?: string;
  linkLabel?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`col-span-6 min-w-0 rounded-md bg-white px-4 pb-2 pt-3 shadow-sm ring-1 ring-gray-200 ${
        wide ? '' : 'sm:col-span-3'
      }`}
    >
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold text-gray-900">
          {title}
        </h2>
        {to && (
          <Link
            to={to}
            aria-label={`${linkLabel}: ${title}`}
            className="text-primary-700 hover:text-primary-900 -me-2 inline-flex min-h-9 shrink-0 items-center rounded-md px-2 text-sm font-semibold"
          >
            {linkLabel}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * The first few of one kind of record. The page with all of them is one tap
 * away, so the summary stays a summary however long the record gets.
 */
export function SummaryListCard({
  title,
  to,
  rows,
  limit = 4,
}: {
  title: string;
  to: string;
  rows: SummaryRow[];
  limit?: number;
}) {
  const { t } = useInterfaceLanguage();
  if (rows.length === 0) return null;

  return (
    <SummaryCard
      title={title}
      to={to}
      linkLabel={
        rows.length > limit
          ? t('See all {count}').replace('{count}', String(rows.length))
          : t('See all')
      }
    >
      <ul className="divide-y divide-gray-100">
        {rows.slice(0, limit).map((row) => (
          <li
            key={row.id}
            className="flex items-baseline justify-between gap-3 py-2 text-sm"
          >
            <span className="min-w-0 break-words">
              <span className="block font-medium text-gray-900">
                <bdi>{row.title}</bdi>
              </span>
              {row.detail && (
                <span className="block text-gray-600">{row.detail}</span>
              )}
            </span>
            {row.date && (
              <span className="shrink-0 text-xs text-gray-600">{row.date}</span>
            )}
          </li>
        ))}
      </ul>
    </SummaryCard>
  );
}
