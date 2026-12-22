import { format } from 'date-fns';

/** Today, as the reader's own calendar has it — not UTC's. */
export function localDateInputValue(date = new Date()): string {
  return format(date, 'yyyy-MM-dd');
}

/** Now, in the shape a `datetime-local` input expects: the reader's clock. */
export function localDateTimeInputValue(date = new Date()): string {
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

/**
 * The stored timestamp for a record that has a day but no time.
 *
 * Stored dates are shown in the reader's time zone, so the hour is picked to
 * keep the same day in as many zones as one hour can: 10:00 UTC is still the
 * entered day from Hawaii (UTC-10) to New Zealand in summer (UTC+13). Noon,
 * used before, had already become tomorrow in New Zealand.
 */
export function dayToTimestamp(day: string): string {
  return new Date(`${day}T10:00:00.000Z`).toISOString();
}
