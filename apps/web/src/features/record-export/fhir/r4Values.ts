/** Building blocks for turning stored FHIR values into valid R4 ones. */

// Stored records come from many senders and two FHIR versions, so their shape
// is only known by looking.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = any;

export const HL7 = 'http://terminology.hl7.org/CodeSystem/';
const UCUM_SYSTEM = 'http://unitsofmeasure.org';
const XHTML = 'http://www.w3.org/1999/xhtml';

export const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Zero, one or many of something, as a list. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function list(...values: unknown[]): any[] {
  return values
    .flat()
    .filter((value) => value !== undefined && value !== null && value !== '');
}

export const first = (value: unknown) => list(value)[0];

export const concept = (value: unknown) =>
  typeof value === 'string' ? { text: value } : value;

export const hl7Concept = (system: string, code?: string) =>
  code ? { coding: [{ system: HL7 + system, code }] } : undefined;

export function codeOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value.toLowerCase();
  const found = first(value);
  return (found?.coding?.[0]?.code || found?.text)?.toLowerCase();
}

/** A code R4 allows, or the closest honest stand-in. */
export const allowedCode = (
  allowed: string,
  value: unknown,
  fallback: string,
): string =>
  typeof value === 'string' && allowed.split(' ').includes(value)
    ? value
    : fallback;

/** DSTU2 notes may be a plain string; R4 notes are a list of annotations. */
export const annotations = (...values: unknown[]): Loose[] =>
  list(...values)
    .map((note) => (typeof note === 'string' ? { text: note } : note))
    .filter((note) => note?.text);

export const actors = (value: unknown) =>
  list(value).map((performer) =>
    performer.actor || performer.function ? performer : { actor: performer },
  );

/** R4 needs a time zone whenever there is a time. */
export function dateTime(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  if (/^\d{4}(-\d\d(-\d\d)?)?$/.test(value)) return value;
  if (/T.*(Z|[+-]\d\d:\d\d)$/.test(value)) return value;
  const parsed = new Date(value.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export const dateOnly = (value: unknown) =>
  typeof value === 'string' ? value.slice(0, 10) : undefined;

export function instant(value: unknown): string | undefined {
  const at = dateTime(value);
  return at && at.length > 10 ? at : undefined;
}

/** Units as people write them, and the UCUM code each one stands for. */
const UCUM_CODES: Record<string, string> = {
  mmHg: 'mm[Hg]',
  bpm: '/min',
  'breaths/min': '/min',
  '°C': 'Cel',
  '°F': '[degF]',
  lb: '[lb_av]',
  lbs: '[lb_av]',
  in: '[in_i]',
  'kg/m²': 'kg/m2',
  ...Object.fromEntries(
    ['kg', 'g', 'cm', 'm', 'kg/m2', '%', 'mg/dL', 'mmol/L', '/min'].map(
      (unit) => [unit, unit],
    ),
  ),
};

/** A typed-in quantity: numeric, and coded only when the unit is known. */
export function typedQuantity(
  quantity: Loose | undefined,
  inheritedUnit?: string,
): Loose | undefined {
  if (!quantity || quantity.value === '' || quantity.value == null) {
    return undefined;
  }
  const value = Number(quantity.value);
  if (!Number.isFinite(value)) return undefined;
  const unit = quantity.unit || inheritedUnit;
  const claimsUcum = quantity.system === UCUM_SYSTEM;
  const code = UCUM_CODES[unit] ?? (claimsUcum && !unit ? quantity.code : null);
  if (code) return { ...quantity, value, unit, system: UCUM_SYSTEM, code };
  return {
    ...quantity,
    value,
    unit,
    system: claimsUcum ? undefined : quantity.system,
    code: claimsUcum ? undefined : quantity.code,
  };
}

/** Code systems HL7 moved between DSTU2 and R4. */
const MOVED_SYSTEMS: Record<string, string> = {
  'http://hl7.org/fhir/observation-category': `${HL7}observation-category`,
  'http://hl7.org/fhir/condition-category': `${HL7}condition-category`,
  'http://hl7.org/fhir/v2/0078': `${HL7}v3-ObservationInterpretation`,
  'http://hl7.org/fhir/v2/0074': `${HL7}v2-0074`,
  'http://hl7.org/fhir/v3/ActSite': `${HL7}v3-ActSite`,
  'http://hl7.org/fhir/v3/RouteOfAdministration': `${HL7}v3-RouteOfAdministration`,
  'http://hl7.org/fhir/data-absent-reason': `${HL7}data-absent-reason`,
  'http://hl7.org/fhir/medication-statement-category': `${HL7}medication-statement-category`,
  'http://hl7.org/fhir/sid/icd-9-cm/diagnosis':
    'http://hl7.org/fhir/sid/icd-9-cm',
};

/** Drops what FHIR JSON forbids (null, '', {}, []) and renames moved systems. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function clean(value: any, key = ''): any {
  if (Array.isArray(value)) {
    const items = value
      .map((item) => clean(item, key))
      .filter((item) => item !== undefined);
    return items.length ? items : undefined;
  }
  if (isObject(value)) {
    // A sender's end before its start is a typing slip; the start still stands.
    if (value.start && value.end && value.end < value.start) {
      return clean({ ...value, end: undefined }, key);
    }
    const entries = Object.entries(value)
      .map(([name, item]) => [name, clean(item, name)] as const)
      .filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  if (value === null || value === undefined || value === '') return undefined;
  if (key === 'system') {
    // Some portals append their own words to an OID, which no longer is one.
    if (/^urn:oid:/.test(value) && !/^urn:oid:[0-2](\.\d+)+$/.test(value)) {
      return undefined;
    }
    return MOVED_SYSTEMS[value] ?? value;
  }
  return value;
}

const escapeXml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br/>');

/** The readable narrative as XHTML, with `extra` words added at the end. */
export function narrative(
  text: Loose | undefined,
  extra: string,
): Loose | undefined {
  const stored = String(text?.div ?? '').trim();
  if (!stored && !extra) return undefined;
  const status = text?.status || 'generated';
  if (!/^<div[\s>]/.test(stored)) {
    const words = [stored, extra].filter(Boolean).join('\n');
    return { status, div: `<div xmlns="${XHTML}">${escapeXml(words)}</div>` };
  }
  const div = /^<div[^>]*xmlns=/.test(stored)
    ? stored
    : stored.replace(/^<div/, `<div xmlns="${XHTML}"`);
  return {
    status,
    div: extra
      ? div.replace(/<\/div>\s*$/, `<p>${escapeXml(extra)}</p></div>`)
      : div,
  };
}
