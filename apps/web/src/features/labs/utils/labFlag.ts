import {
  getReferenceRangeHigh,
  getReferenceRangeLow,
  getReferenceRangeString,
  getStatedInterpretationFlag,
  getValueQuantity,
} from '../../timeline/utils/fhirpathParsers';
import type {
  LabFlag,
  LabReferenceOverlay,
  ReferenceKind,
} from '../enrichment/types';
import type { LabDocument } from '../types';

/**
 * Where one result stands. The labs table and the lab's own page each worked
 * this out for themselves, and called the same lymphocyte count "Borderline"
 * and "High".
 *
 * The lab's flag wins when it raises one. Otherwise the value is measured
 * against the range printed with it, and with neither the answer is
 * `unknown`: a result nobody gave a range for was shown as "In range".
 */
export function labResultFlag(lab: LabDocument): LabFlag {
  const stated = getStatedInterpretationFlag(lab);
  if (stated && stated !== 'normal') return stated;

  const value = Number(getValueQuantity(lab) ?? NaN);
  const text = getReferenceRangeString(lab);
  const parsed = text ? parseNumericReferenceRange(text) : undefined;
  const low = parsed?.low ?? toNumber(getReferenceRangeLow(lab)?.value);
  const high = parsed?.high ?? toNumber(getReferenceRangeHigh(lab)?.value);
  if (!Number.isNaN(value) && (low !== undefined || high !== undefined)) {
    return evaluateFlag(parsed?.kind || 'range', value, low, high, 'unknown');
  }
  return stated ?? 'unknown';
}

function toNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isNaN(number) ? undefined : number;
}

export function parseNumericReferenceRange(
  display: string,
): Pick<LabReferenceOverlay, 'kind' | 'low' | 'high'> | undefined {
  const normalized = display
    .replace(/[≤]/g, '<=')
    .replace(/[≥]/g, '>=')
    .replace(/[–—]/g, '-')
    .replace(/,/g, '');
  const lteMatch = normalized.match(/^(<=|<)\s*(-?\d+(?:\.\d+)?)/);
  if (lteMatch?.[1] && lteMatch[2]) {
    return {
      kind: lteMatch[1] === '<=' ? 'lte' : 'lt',
      high: Number(lteMatch[2]),
    };
  }
  const gteMatch = normalized.match(/^(>=|>)\s*(-?\d+(?:\.\d+)?)/);
  if (gteMatch?.[1] && gteMatch[2]) {
    return { kind: 'gte', low: Number(gteMatch[2]) };
  }
  const rangeMatch = normalized.match(
    /(-?\d+(?:\.\d+)?)\s*(?:-|to)\s*(-?\d+(?:\.\d+)?)/i,
  );
  if (rangeMatch?.[1] && rangeMatch[2]) {
    return {
      kind: 'range',
      low: Number(rangeMatch[1]),
      high: Number(rangeMatch[2]),
    };
  }
  return undefined;
}

export function evaluateFlag(
  kind: ReferenceKind,
  value: number,
  low: number | undefined,
  high: number | undefined,
  fallback: LabFlag,
): LabFlag {
  if (kind === 'note' || kind === 'text') return fallback;
  if (
    (kind === 'range' || kind === 'gte') &&
    low !== undefined &&
    value < low
  ) {
    return 'low';
  }
  if (
    (kind === 'range' || kind === 'lt' || kind === 'lte') &&
    high !== undefined
  ) {
    if (kind === 'lt' && value >= high) return 'high';
    if (kind === 'lte' && value > high) return 'high';
    if (kind === 'range' && value > high) return 'high';
  }
  return 'normal';
}
