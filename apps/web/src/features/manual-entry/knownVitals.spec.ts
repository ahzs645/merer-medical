import { vitalValueProblem } from './knownVitals';
import { getManualObservationValue } from '../../shared/utils/manualRecordUtils';
import { buildClinicalDocument } from './manualRecordBuilders';
import { parseManualObservationFields } from './manualRecordParsing';

function vital(title: string, value: string, unit: string) {
  return buildClinicalDocument({
    connectionId: 'c-1',
    userId: 'u-1',
    recordType: 'vital',
    recordDate: '2026-12-22T10:00:00.000Z',
    title,
    notes: '',
    fileName: '',
    fileContentType: '',
    observation: {
      valueKind: 'quantity',
      comparator: '',
      value,
      unit,
      rangeLow: '',
      rangeHigh: '',
      rangeText: '',
      interpretation: '',
      absentReason: 'pending',
    },
  });
}

describe('hand-entered vitals', () => {
  it('stores a blood pressure as two coded readings', () => {
    const doc = vital('Blood pressure', '118/76', 'mmHg');
    const { resource } = doc.data_record.raw as {
      resource: {
        valueString?: string;
        component: Array<{
          code: { coding: Array<{ code: string }> };
          valueQuantity: { value: number; code: string };
        }>;
      };
    };
    expect(doc.metadata?.loinc_coding).toEqual(['85354-9']);
    expect(
      resource.component.map((c) => [
        c.code.coding[0].code,
        c.valueQuantity.value,
        c.valueQuantity.code,
      ]),
    ).toEqual([
      ['8480-6', 118, 'mm[Hg]'],
      ['8462-4', 76, 'mm[Hg]'],
    ]);
    expect(resource.valueString).toBeUndefined();
  });

  it('shows and reopens it as it was typed', () => {
    const doc = vital('Blood pressure', '118/76', 'mmHg');
    expect(getManualObservationValue(doc)).toBe('118/76 mmHg');
    expect(parseManualObservationFields(doc)).toMatchObject({
      valueKind: 'quantity',
      value: '118/76',
      unit: 'mmHg',
    });
  });

  it('codes the everyday names, and leaves the rest alone', () => {
    expect(vital('Weight', '72', 'kg').metadata?.loinc_coding).toEqual([
      '29463-7',
    ]);
    expect(vital('Grip strength', '30', 'kg').metadata?.loinc_coding).toEqual(
      [],
    );
  });
});

describe('vitalValueProblem', () => {
  it.each([
    ['Heart rate', 'quantity', '72'],
    ['Body temperature', 'quantity', '37,5'],
    ['Oxygen saturation', 'quantity', '> 95'],
    ['Blood pressure', 'quantity', '120/80'],
    ['Heart rhythm', 'string', 'regular'],
    ['Heart rate', 'absent', ''],
  ] as const)('accepts %s (%s) %s', (title, kind, value) => {
    expect(vitalValueProblem(title, kind, value)).toBeUndefined();
  });

  it.each([
    ['Heart rate', 'quantity', ''],
    ['Heart rate', 'quantity', 'fast'],
    ['Body weight', 'quantity', '1,200'],
    ['Blood pressure', 'quantity', '120'],
    ['Blood pressure', 'quantity', '120/'],
    ['Heart rhythm', 'string', '  '],
  ] as const)('stops %s (%s) "%s"', (title, kind, value) => {
    expect(vitalValueProblem(title, kind, value)).toBeTruthy();
  });
});
