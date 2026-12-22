import { formatDisplayText } from './StyleUtils';
import { safeFormatDate } from './dateFormatters';
import { firstText, isRecord } from './fhirText';

export interface RecordFact {
  label: string;
  value: string;
}

/** Plumbing: true of the file rather than of the person. */
const SKIPPED = new Set([
  'resourceType',
  'id',
  'meta',
  'text',
  'language',
  'implicitRules',
  'contained',
  'extension',
  'modifierExtension',
  'identifier',
  'subject',
  'patient',
  'intent',
]);

const LABELS: Record<string, string> = {
  code: 'Name',
  status: 'Status',
  lifecycleStatus: 'Status',
  achievementStatus: 'Progress',
  category: 'Category',
  priority: 'Priority',
  description: 'Description',
  note: 'Notes',
  notes: 'Notes',
  reasonCode: 'Reason',
  reasonReference: 'Reason',
  requester: 'Requested by',
  performer: 'Performed by',
  author: 'Author',
  recorder: 'Recorded by',
  encounter: 'Visit',
  location: 'Place',
  bodySite: 'Body site',
  outcome: 'Outcome',
  complication: 'Complications',
  followUp: 'Follow-up',
  period: 'Dates',
  performedPeriod: 'Dates',
  performedDateTime: 'Date',
  occurrenceDateTime: 'Planned for',
  authoredOn: 'Requested on',
  startDate: 'Started',
  statusDate: 'Status date',
  created: 'Created',
  target: 'Target',
  addresses: 'For',
  activity: 'Activities',
  goal: 'Goals',
  careTeam: 'Care team',
};

const day = (value: unknown) =>
  typeof value === 'string' && /^\d{4}(-\d{2}){0,2}/.test(value)
    ? // A year or a month on its own is as much as the source knew.
      value.length < 10
      ? value
      : safeFormatDate(value, 'PP', value)
    : undefined;

function readable(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return `${value}`;
  if (typeof value === 'string') return day(value) ?? value;
  if (Array.isArray(value)) {
    const parts = value.map(readable).filter(Boolean);
    return [...new Set(parts)].join('\n') || undefined;
  }
  if (!isRecord(value)) return undefined;
  if (value['start'] || value['end']) {
    return [day(value['start']), day(value['end'])].filter(Boolean).join(' – ');
  }
  if (value['value'] !== undefined) {
    return [value['value'], value['unit']].filter(Boolean).join(' ');
  }
  // A reference with nothing but an id says nothing to a reader.
  if (value['reference'] && !value['display']) return undefined;
  const own = firstText(value);
  if (own) return own;
  // `target`, `activity.detail`, `performer.actor`: say what is inside.
  return (
    Object.entries(value)
      .filter(([key]) => !SKIPPED.has(key))
      .map(([, inner]) => readable(inner))
      .filter(Boolean)
      .join(' · ') || undefined
  );
}

/**
 * Imported packages write one day into four fields (`date`, `issued`,
 * `recordedDate`…) and one paragraph into two. The first is enough. People are
 * left alone: who asked and who did it are two facts, even with one answer.
 */
function isNotARepeat(fact: RecordFact, index: number, all: RecordFact[]) {
  const repeatable = /\d{4}$/.test(fact.value) || fact.value.length > 40;
  return (
    !repeatable ||
    all.findIndex((other) => other.value === fact.value) === index
  );
}

/** Every readable thing a record says, for the cards that only show its name. */
export function recordFacts(resource: unknown, title?: string): RecordFact[] {
  if (!isRecord(resource)) return [];
  const shown = title?.trim().toLowerCase();
  return Object.entries(resource)
    .filter(([key]) => !SKIPPED.has(key) && !key.startsWith('_'))
    .map(([key, value]) => {
      const text = readable(value);
      return {
        label: LABELS[key] ?? formatDisplayText(key.replace(/([A-Z])/g, ' $1')),
        value: ['status', 'lifecycleStatus', 'priority'].includes(key)
          ? text && formatDisplayText(text)
          : text,
      };
    })
    .filter(
      (fact): fact is RecordFact =>
        Boolean(fact.value) && fact.value?.trim().toLowerCase() !== shown,
    )
    .filter(isNotARepeat);
}
