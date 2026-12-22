import type { ManualObservationValueKind } from './clinicalTerminology';
import type { ClinicalManualRecordKind } from './manualRecordTypes';

export const LOINC_SYSTEM = 'http://loinc.org';

export type VitalCoding = { system: string; code: string; display: string };

const BLOOD_PRESSURE = '85354-9';

/**
 * The vitals the form offers by name, with the code each one is known by.
 *
 * Typed or tapped, "Blood pressure" used to be saved as words only, so
 * nothing that looks for a blood pressure by its code found it: the yearly
 * check stayed due and a weight never reached the growth charts.
 */
const KNOWN_VITALS: Array<[RegExp, string, string]> = [
  [
    /^(blood pressure|bp)$/i,
    BLOOD_PRESSURE,
    'Blood pressure panel with all children optional',
  ],
  [/^(heart rate|pulse|pulse rate)$/i, '8867-4', 'Heart rate'],
  [/^(body weight|weight)$/i, '29463-7', 'Body weight'],
  [/^(body height|height)$/i, '8302-2', 'Body height'],
  [/^(body mass index|bmi)$/i, '39156-5', 'Body mass index (BMI) [Ratio]'],
  [/^(body temperature|temperature)$/i, '8310-5', 'Body temperature'],
  [
    /^(oxygen saturation|spo2|spo₂)$/i,
    '2708-6',
    'Oxygen saturation in Arterial blood',
  ],
  [/^(respiratory rate|breathing rate)$/i, '9279-1', 'Respiratory rate'],
];

export function knownVitalCoding(
  recordType: ClinicalManualRecordKind,
  title: string,
): VitalCoding | undefined {
  if (recordType !== 'vital') return undefined;
  const match = KNOWN_VITALS.find(([name]) => name.test(title.trim()));
  return match
    ? { system: LOINC_SYSTEM, code: match[1], display: match[2] }
    : undefined;
}

export function isBloodPressureName(title: string): boolean {
  return knownVitalCoding('vital', title)?.code === BLOOD_PRESSURE;
}

/** What stops this reading from being saved, or nothing. */
export function vitalValueProblem(
  title: string,
  valueKind: ManualObservationValueKind,
  value: string,
): string | undefined {
  if (valueKind === 'absent') return undefined;
  if (isBloodPressureName(title) && valueKind === 'quantity') {
    const coding = knownVitalCoding('vital', title);
    return parseBloodPressure(coding, value)
      ? undefined
      : 'Enter both numbers, such as 120 and 80, or tick Not measured.';
  }
  if (!value.trim()) return 'Enter the reading, or tick Not measured.';
  if (
    valueKind === 'quantity' &&
    !/^(<=|>=|<|>)?\s*-?\d+(\.\d+|,\d{1,2})?$/.test(value.trim())
  ) {
    return 'Enter a number. For words, choose Text under More details.';
  }
  return undefined;
}

/** "120/80" as its two readings, when the record is a blood pressure. */
export function parseBloodPressure(
  coding: { system: string; code: string } | undefined,
  value: string,
): { systolic: number; diastolic: number } | undefined {
  if (coding?.system !== LOINC_SYSTEM || coding.code !== BLOOD_PRESSURE) {
    return undefined;
  }
  const match = /^(\d{2,3})\s*(?:\/|over)\s*(\d{2,3})$/i.exec(value.trim());
  return match
    ? { systolic: Number(match[1]), diastolic: Number(match[2]) }
    : undefined;
}
