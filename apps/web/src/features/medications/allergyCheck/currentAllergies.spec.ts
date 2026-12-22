import type { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { currentAllergies } from './currentAllergies';

const doc = (
  id: string,
  resource: Record<string, unknown>,
  format = 'FHIR.R4',
) =>
  ({
    id,
    data_record: {
      format,
      resource_type: 'allergyintolerance',
      raw: { resource: { resourceType: 'AllergyIntolerance', ...resource } },
    },
    metadata: {},
  }) as unknown as ClinicalDocument;

const status = (code: string) => ({ coding: [{ code }] });

describe('currentAllergies', () => {
  it('keeps the reaction and every wording on the record', () => {
    const { allergies } = currentAllergies([
      doc('a', {
        clinicalStatus: status('active'),
        code: { text: 'PCN', coding: [{ display: 'Penicillin V' }] },
        reaction: [{ manifestation: [{ text: 'Hives' }], severity: 'mild' }],
      }),
    ]);
    expect(allergies).toEqual([
      {
        id: 'a',
        name: 'PCN',
        names: ['PCN', 'Penicillin V'],
        reaction: 'Hives - mild',
      },
    ]);
  });

  it('leaves out what no longer stands, in either FHIR version', () => {
    expect(
      currentAllergies([
        doc('resolved', {
          clinicalStatus: status('resolved'),
          code: { text: 'Codeine' },
        }),
        doc('inactive', {
          clinicalStatus: { text: 'Inactive' },
          code: { text: 'Codeine' },
        }),
        doc('refuted', {
          verificationStatus: status('refuted'),
          code: { text: 'Codeine' },
        }),
        doc(
          'old',
          { status: 'inactive', substance: { text: 'Codeine' } },
          'FHIR.DSTU2',
        ),
      ]),
    ).toEqual({ allergies: [], negationCount: 0 });
  });

  it('counts "no known allergy" records instead of listing them', () => {
    const { allergies, negationCount } = currentAllergies([
      doc(
        'none',
        { status: 'confirmed', substance: { text: 'No Known Allergies' } },
        'FHIR.DSTU2',
      ),
      doc(
        'latex',
        { status: 'confirmed', substance: { text: 'LATEX' } },
        'FHIR.DSTU2',
      ),
    ]);
    expect(allergies.map(({ name }) => name)).toEqual(['LATEX']);
    expect(negationCount).toBe(1);
  });
});
