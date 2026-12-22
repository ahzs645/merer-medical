import { TextEncoder } from 'util';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { UserDocument } from '../../../models/user-document/UserDocument.type';
import { buildClinicalDocument } from '../../manual-entry/manualRecordBuilders';
import { buildR4Bundle } from './buildR4Bundle';
import R4_ELEMENTS from './r4Elements.json';
import { Loose } from './r4Values';
import { stableUuid } from './stableUuid';

Object.assign(globalThis, { TextEncoder });

const user = {
  id: 'user-1',
  first_name: 'Ada',
  last_name: 'Smith',
  gender: 'F',
  birthday: '2012-02-23',
} as unknown as UserDocument;

const DATE = '2026-12-22T10:00:00.000Z';

function typed(
  recordType: Parameters<typeof buildClinicalDocument>[0]['recordType'],
  title: string,
  extra: Loose = {},
) {
  return buildClinicalDocument({
    connectionId: 'c',
    userId: 'user-1',
    recordType,
    recordDate: DATE,
    title,
    notes: 'Line <one> & two',
    fileName: '',
    fileContentType: '',
    ...extra,
  });
}

function stored(resource: Loose, extra: Loose = {}): ClinicalDocument {
  return {
    id: `c|user-1|${resource.id}`,
    connection_record_id: 'c',
    user_id: 'user-1',
    data_record: {
      raw: {
        fullUrl: `https://portal.example/${resource.resourceType}/${resource.id}`,
        resource,
      },
      format: 'FHIR.DSTU2',
      content_type: 'application/json',
      resource_type: String(resource.resourceType).toLowerCase(),
      version_history: [],
    },
    metadata: {
      id: `https://portal.example/${resource.resourceType}/${resource.id}`,
      date: DATE,
      ...extra,
    },
  } as unknown as ClinicalDocument;
}

function convert(...docs: ClinicalDocument[]): Loose[] {
  return buildR4Bundle(docs, user).entry.map((entry) => entry.resource);
}

describe('buildR4Bundle', () => {
  it('starts with the person, and links every record to them', () => {
    const { entry } = buildR4Bundle(
      [typed('condition', 'Asthma'), typed('immunization', 'Flu shot')],
      user,
    );
    expect(entry[0].resource).toMatchObject({
      resourceType: 'Patient',
      name: [{ family: 'Smith', given: ['Ada'] }],
      gender: 'female',
      birthDate: '2012-02-23',
    });
    expect(entry[1].resource.subject.reference).toBe(entry[0].fullUrl);
    expect(entry[2].resource.patient.reference).toBe(entry[0].fullUrl);
    entry.forEach((item) =>
      expect(item.fullUrl).toBe(`urn:uuid:${item.resource.id}`),
    );
  });

  it('puts typed entries in the elements R4 reads', () => {
    const [, medication, vaccine, allergy, visit, condition] = convert(
      typed('medicationstatement', 'Metformin'),
      typed('immunization', 'Influenza'),
      typed('allergyintolerance', 'Peanut'),
      typed('encounter', 'Check-up'),
      typed('condition', 'Asthma'),
    );
    expect(medication.medicationCodeableConcept.text).toBe('Metformin');
    expect(vaccine).toMatchObject({
      status: 'completed',
      vaccineCode: { text: 'Influenza' },
      occurrenceDateTime: DATE,
    });
    expect(allergy.clinicalStatus.coding[0].code).toBe('active');
    expect(visit).toMatchObject({
      status: 'finished',
      type: [{ text: 'Check-up' }],
      period: { start: DATE },
    });
    // The entry form repeats a visit's notes as its location.
    expect(visit.location).toBeUndefined();
    expect(condition.text.div).toBe(
      '<div xmlns="http://www.w3.org/1999/xhtml">Line &lt;one&gt; &amp; two</div>',
    );
  });

  it('uses no element R4 does not define', () => {
    const types = [
      'condition',
      'medicationstatement',
      'immunization',
      'procedure',
      'allergyintolerance',
      'encounter',
      'careplan',
      'goal',
      'familymemberhistory',
      'lab',
      'vital',
      'visionprescription',
      'coverage',
      'servicerequest',
    ] as Parameters<typeof typed>[0][];
    for (const resource of convert(...types.map((t) => typed(t, 'Name')))) {
      const allowed = (R4_ELEMENTS as Record<string, string>)[
        resource.resourceType
      ].split(' ');
      expect(
        Object.keys(resource).filter(
          (key) => key !== 'resourceType' && !allowed.includes(key),
        ),
      ).toEqual([]);
    }
  });

  it('writes a typed heart rate with its UCUM code', () => {
    const [, heartRate] = convert(
      typed('vital', 'Heart rate', {
        observation: {
          valueKind: 'quantity',
          comparator: '',
          value: '70',
          unit: 'bpm',
          rangeLow: '60',
          rangeHigh: '',
          rangeText: '',
          interpretation: '',
          absentReason: 'pending',
        },
      }),
    );
    expect(heartRate.valueQuantity).toMatchObject({
      value: 70,
      unit: 'bpm',
      code: '/min',
    });
    expect(heartRate.referenceRange[0].low.value).toBe(60);
  });

  it('converts what a DSTU2 portal sends', () => {
    const [, allergy, vaccine, order] = convert(
      stored({
        resourceType: 'AllergyIntolerance',
        id: 'a',
        status: 'refuted',
        substance: { text: 'Penicillin' },
        criticality: 'CRITH',
      }),
      stored({
        resourceType: 'Immunization',
        id: 'i',
        wasNotGiven: true,
        reported: true,
        date: '2020-01-02',
        vaccineCode: { text: 'MMR' },
      }),
      stored({
        resourceType: 'MedicationOrder',
        id: 'm',
        status: 'active',
        note: 'With food',
        medicationCodeableConcept: { text: 'Metformin' },
      }),
    );
    expect(allergy).toMatchObject({
      code: { text: 'Penicillin' },
      criticality: 'high',
      clinicalStatus: { coding: [{ code: 'inactive' }] },
      verificationStatus: { coding: [{ code: 'refuted' }] },
    });
    expect(vaccine).toMatchObject({
      status: 'not-done',
      primarySource: false,
      occurrenceDateTime: '2020-01-02',
    });
    expect(order).toMatchObject({
      resourceType: 'MedicationRequest',
      intent: 'order',
      note: [{ text: 'With food' }],
    });
  });

  it('keeps details R4 has no element for as words', () => {
    const [, condition, report] = convert(
      stored({
        resourceType: 'Condition',
        id: 'c',
        performer: [{ display: 'Dr. Lee' }],
        note: [{ text: 'Watch it' }],
      }),
      stored({
        resourceType: 'DiagnosticReport',
        id: 'd',
        status: 'final',
        note: [{ text: 'Repeat in May' }],
      }),
    );
    expect(condition.note.map((note: Loose) => note.text)).toEqual([
      'Watch it',
      'Clinician: Dr. Lee',
    ]);
    expect(report.text.div).toContain('Repeat in May');
  });

  it('links records to each other, and leaves no dead references', () => {
    const [, visit, result] = convert(
      stored({ resourceType: 'Encounter', id: 'e', class: 'outpatient' }),
      stored({
        resourceType: 'Observation',
        id: 'o',
        status: 'final',
        encounter: { reference: 'Encounter/e' },
        performer: [{ reference: 'not a reference' }],
      }),
    );
    expect(visit.class.code).toBe('AMB');
    expect(result.encounter.reference).toBe(`urn:uuid:${visit.id}`);
    expect(result.performer).toEqual([{ display: 'not a reference' }]);
  });

  it('puts a stored file inside its document, and wraps a loose one', () => {
    const file = (id: string, raw: string) =>
      ({
        ...stored({ id }),
        data_record: { raw, content_type: 'application/pdf' },
        metadata: { id, date: DATE, display_name: `File ${id}` },
      }) as unknown as ClinicalDocument;
    const [, document, loose, ...rest] = convert(
      stored({
        resourceType: 'DocumentReference',
        id: 'doc',
        content: [{ attachment: { url: 'f1' } }],
      }),
      file('f1', 'data:application/pdf;base64,QUJD'),
      file('f2', 'plain é'),
    );
    expect(rest).toEqual([]);
    expect(document.content[0].attachment).toEqual({
      contentType: 'application/pdf',
      data: 'QUJD',
      title: 'File f1',
    });
    expect(loose).toMatchObject({
      resourceType: 'DocumentReference',
      content: [{ attachment: { data: 'cGxhaW4gw6k=' } }],
    });
  });

  it('does not invent a date for a record that came without one', () => {
    const [, vaccine] = convert(
      stored(
        { resourceType: 'Immunization', id: 'i', vaccineCode: { text: 'MMR' } },
        { date: '1970-01-01T00:00:00.000Z' },
      ),
    );
    expect(vaccine.occurrenceDateTime).toBeUndefined();
    expect(vaccine.occurrenceString).toBe('Date not recorded');
  });

  it('gives the same ids every time', () => {
    const docs = [typed('condition', 'Asthma')];
    const now = new Date(DATE);
    expect(buildR4Bundle(docs, user, now)).toEqual(
      buildR4Bundle(docs, user, now),
    );
    expect(stableUuid('a')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(stableUuid('a')).not.toBe(stableUuid('b'));
  });
});
