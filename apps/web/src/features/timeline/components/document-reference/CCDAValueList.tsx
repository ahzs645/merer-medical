import { ReactNode } from 'react';

import { Reading } from '../../../../shared/components/Reading';
import { parseDateString } from './parseCCDA/parseCCDA';

/**
 * Hospital files write units in UCUM. Set straight after the number, the
 * thousands unit `10+3/ul` turned a platelet count of 123 into "12310+3/ul".
 */
export function readableUnit(unit?: string | null) {
  return (unit || '')
    .replace(/^10[+*](\d+)/, 'x10E$1')
    .replace('mm[Hg]', 'mmHg');
}

export function withUnit(value?: string | null, unit?: string | null) {
  return [value, readableUnit(unit)].filter(Boolean).join(' ');
}

export function takenOn(label: string, dates: Iterable<string | null>) {
  const known = [...dates].filter((date): date is string => Boolean(date));
  return known.length > 0
    ? `${label} ${known.map(parseDateString).join('; ')}`
    : undefined;
}

/** Name on one side, value on the other, at any width. */
export function CCDAValueList({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: string;
}) {
  return (
    <>
      <dl className="divide-y divide-gray-200">{children}</dl>
      {footer && <p className="mb-4 mt-2 text-sm text-gray-600">{footer}</p>}
    </>
  );
}

export function CCDAValueRow({
  title,
  value,
  unit,
  note,
  outOfRange = false,
}: {
  title?: string | null;
  value?: string | null;
  unit?: string | null;
  note?: string;
  outOfRange?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="min-w-0 flex-1 break-words font-medium text-gray-900">
        <bdi>{title}</bdi>
        {note && (
          <span className="block text-xs font-normal text-gray-600">
            {note}
          </span>
        )}
      </dt>
      <dd
        className={`max-w-[60%] shrink-0 break-words text-end ${
          outOfRange ? 'font-semibold text-red-700' : 'text-gray-900'
        }`}
      >
        <Reading>{withUnit(value, unit) || '–'}</Reading>
        {outOfRange && (
          <span className="block text-xs font-medium">Outside range</span>
        )}
      </dd>
    </div>
  );
}
