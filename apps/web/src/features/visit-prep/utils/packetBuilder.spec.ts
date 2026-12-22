import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { buildPacket } from './packetBuilder';
import { buildPacketHtml, buildPacketMarkdown } from './packetExport';

let id = 0;
function record(
  type: string,
  resource: Record<string, unknown>,
  name = 'Record',
): ClinicalDocument {
  id += 1;
  return {
    id: `r${id}`,
    data_record: { resource_type: type, raw: { resource } },
    metadata: { display_name: name, date: '2026-01-15T10:00:00.000Z' },
  } as unknown as ClinicalDocument;
}
const many = (count: number, type: string, resource = {}) =>
  Array.from({ length: count }, (_, i) =>
    record(type, resource, `${type} ${i + 1}`),
  );
const options = {
  includeProblems: true,
  includeMedications: true,
  includeAllergies: true,
  includeLabs: true,
  includeDocuments: true,
  includeImaging: true,
  includeProcedures: true,
  includeQuestions: false,
};

describe('buildPacket', () => {
  it('lists every problem, medication and allergy', () => {
    const packet = buildPacket([
      ...many(12, 'condition'),
      ...many(11, 'medicationstatement'),
      ...many(10, 'allergyintolerance'),
    ]);
    expect(packet.problems).toHaveLength(12);
    expect(packet.medications).toHaveLength(11);
    expect(packet.allergies).toHaveLength(10);
    expect(packet.shortenedFrom).toEqual({});
  });

  it('says so in both downloads when a recent list is shortened', () => {
    const packet = buildPacket(many(12, 'procedure'));
    expect(packet.procedures).toHaveLength(8);
    const input = {
      packet,
      options,
      questions: '',
      patientName: 'Demo',
      generatedAt: new Date('2026-12-22T12:00:00Z'),
    };
    for (const output of [buildPacketHtml(input), buildPacketMarkdown(input)]) {
      expect(output).toContain('Showing the 8 most recent of 12.');
    }
  });

  it.each([
    ['Not detected', false],
    ['Not Detected (negative)', false],
    ['Non-reactive', false],
    ['Not abnormal', false],
    ['Detected', true],
    ['Positive', true],
    ['High', true],
    ['Abnormal', true],
  ])('reads the flag "%s" as abnormal: %s', (text, abnormal) => {
    // DSTU2 holds one concept here, R4 a list of them.
    for (const interpretation of [{ text }, [{ text }]]) {
      const packet = buildPacket([record('observation', { interpretation })]);
      expect(packet.labs).toHaveLength(abnormal ? 1 : 0);
    }
  });

  it('points out a flag the printed range does not support', () => {
    const [lab] = buildPacket([
      record('observation', {
        interpretation: { text: 'High' },
        valueQuantity: { value: 2.1 },
        referenceRange: [{ low: { value: 1.2 }, high: { value: 2.2 } }],
      }),
    ]).labs;
    expect(lab.detail).toContain('though within the range it printed');
  });

  it('prints instructions as written, with how often', () => {
    const [medication] = buildPacket([
      record('medicationstatement', {
        status: 'active',
        dosage: [
          {
            text: 'take 0.5-1 tablet',
            timing: { code: { text: 'twice daily' } },
          },
        ],
      }),
    ]).medications;
    expect(medication.detail).toBe('Active | take 0.5-1 tablet | twice daily');
  });

  it('leaves out a medication that has not been started', () => {
    expect(
      buildPacket([record('medicationstatement', { status: 'intended' })])
        .medications,
    ).toEqual([]);
  });
});
