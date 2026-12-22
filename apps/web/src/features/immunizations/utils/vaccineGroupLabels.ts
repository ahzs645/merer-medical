import type { VaccineKey } from './vaccineClassification';

/**
 * Friendly "common name (abbreviation/clinical name)" labels for each vaccine
 * group. The format follows the JAMIA study on patient-facing immunization
 * visualizations, which found lay users read records fastest and most
 * accurately when each immunization type is labelled with its common name plus
 * abbreviation and nothing else.
 *
 * See: Design of patient-facing immunization visualizations affects task
 * performance (J Am Med Inform Assoc, 2024).
 */
export const vaccineGroupLabels: Record<
  Exclude<VaccineKey, `other:${string}`>,
  string
> = {
  'covid-19': 'COVID-19',
  influenza: 'Influenza (flu)',
  'tdap-td': 'Tetanus, diphtheria, pertussis (Tdap/Td)',
  dtap: 'Diphtheria, tetanus, pertussis (childhood DTaP)',
  hpv: 'HPV (human papillomavirus)',
  zoster: 'Shingles (zoster)',
  mmr: 'Measles, mumps, rubella (MMR)',
  'hepatitis-a': 'Hepatitis A',
  'hepatitis-b': 'Hepatitis B',
  pneumococcal: 'Pneumococcal',
  meningococcal: 'Meningococcal (ACWY/C)',
  varicella: 'Chickenpox (varicella)',
  'meningococcal-b': 'Meningococcal B',
  polio: 'Polio (IPV/OPV)',
  hib: 'Haemophilus influenzae type b (Hib)',
  rotavirus: 'Rotavirus',
  rsv: 'RSV (respiratory syncytial virus)',
  cholera: 'Cholera',
  typhoid: 'Typhoid',
  'yellow-fever': 'Yellow fever',
  'japanese-encephalitis': 'Japanese encephalitis',
  rabies: 'Rabies',
  mpox: 'Mpox / smallpox',
  bcg: 'Tuberculosis (BCG)',
};

/** The group's label; a vaccine we don't know goes by the name on its record. */
export function vaccineGroupLabel(key: VaccineKey, recordName: string): string {
  return key.startsWith('other:')
    ? recordName
    : vaccineGroupLabels[key as keyof typeof vaccineGroupLabels];
}
