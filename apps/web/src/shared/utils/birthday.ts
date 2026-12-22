import { parseISO } from 'date-fns';

/**
 * The calendar day of a stored birthday, as "yyyy-MM-dd".
 *
 * Birthdays are now saved as that plain day. Profiles saved earlier hold a
 * timestamp: midnight on the birthday *in whatever zone the form was filled
 * in*, converted to UTC. Reading one back in another zone gave the day before
 * or after. The original day is still recoverable without knowing the zone,
 * because local midnight is never far from the UTC midnight of the same date:
 * up to 10:59 UTC it came from the Americas or Britain and the date stands;
 * later than that it came from east of Greenwich and belongs to the next day.
 */
export function birthDay(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const day = /^(\d{4}-\d{2}-\d{2})$/.exec(value.trim());
  if (day) return day[1];
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return undefined;
  if (at.getUTCHours() >= 11) at.setUTCDate(at.getUTCDate() + 1);
  return at.toISOString().slice(0, 10);
}

/** The birthday as local midnight, for comparing against local dates. */
export function birthDate(value: string | undefined): Date | undefined {
  const day = birthDay(value);
  if (!day) return undefined;
  const date = parseISO(day);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Completed years of age. */
export function ageInYears(
  birthday: string | undefined,
  now = new Date(),
): number | undefined {
  const born = birthDate(birthday);
  if (!born) return undefined;
  let age = now.getFullYear() - born.getFullYear();
  const months = now.getMonth() - born.getMonth();
  if (months < 0 || (months === 0 && now.getDate() < born.getDate())) age--;
  return age;
}
