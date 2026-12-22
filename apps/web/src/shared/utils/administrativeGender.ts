/** FHIR's AdministrativeGender codes, the only values a Patient may carry. */
export const GENDER_OPTIONS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
  { value: 'unknown', label: 'Prefer not to say' },
] as const;

export type AdministrativeGender = (typeof GENDER_OPTIONS)[number]['value'];

/**
 * Reads a stored gender as one of those codes. The field used to be free
 * text, so profiles hold "F", "Woman" and "MALE"; anything typed that names
 * neither sex becomes 'other' rather than being dropped.
 */
export function normalizeGender(
  value: string | undefined | null,
): AdministrativeGender | undefined {
  const text = value?.trim().toLowerCase();
  if (!text) return undefined;
  if (/^(f|female|woman|girl)$/.test(text)) return 'female';
  if (/^(m|male|man|boy)$/.test(text)) return 'male';
  if (/^(u|unk|unknown|prefer not to say)$/.test(text)) return 'unknown';
  return 'other';
}

/** The sex to use where reference data only exists for two. */
export function referenceSex(
  value: string | undefined | null,
): 'male' | 'female' | undefined {
  const gender = normalizeGender(value);
  return gender === 'male' || gender === 'female' ? gender : undefined;
}
