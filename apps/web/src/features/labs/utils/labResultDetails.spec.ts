import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { labResultFlag } from './labFlag';
import { getLabGroupInsight, getLabResultDetail } from './labResultDetails';

function lab(
  id: string,
  resource: any,
  metadata: ClinicalDocument['metadata'] = {},
): ClinicalDocument<any> {
  return {
    id,
    user_id: 'user-1',
    connection_record_id: 'connection-1',
    data_record: {
      raw: { resource },
      format: 'FHIR.DSTU2',
      content_type: 'application/json',
      resource_type: 'observation',
      version_history: [],
    },
    metadata: {
      id,
      date: '2026-01-01',
      display_name: 'Hemoglobin',
      ...metadata,
    },
  };
}

describe('labResultDetails', () => {
  it('prefers interpretation flags and provider comments when present', () => {
    const detail = getLabResultDetail(
      lab('lab-1', {
        code: { text: 'Hemoglobin' },
        valueQuantity: { value: 181, unit: 'g/L' },
        referenceRange: [{ text: '135-175 g/L' }],
        interpretation: {
          text: 'High',
          coding: [{ code: 'H', display: 'High' }],
        },
        comments: 'Reviewed by provider.',
        performer: [{ display: 'AHS Calgary Lab' }],
        accessionIdentifier: { value: 'ACC-123' },
      }),
    );

    expect(detail.status).toBe('high');
    expect(detail.statusLabel).toBe('High');
    expect(detail.comments).toEqual(['Reviewed by provider.']);
    expect(detail.performer).toBe('AHS Calgary Lab');
    expect(detail.accessionId).toBe('ACC-123');
  });

  it('falls back to numeric reference range comparison', () => {
    const low = getLabResultDetail(
      lab('lab-2', {
        valueQuantity: { value: 3.1, unit: 'mmol/L' },
        referenceRange: [{ low: { value: 3.5 }, high: { value: 5.0 } }],
      }),
    );

    expect(low.status).toBe('low');
    expect(low.statusLabel).toBe('Low');
  });

  it('summarizes a lab group for the detail page', () => {
    const group = {
      key: 'hemoglobin',
      name: 'Hemoglobin',
      labs: [
        lab('lab-1', {
          valueQuantity: { value: 181, unit: 'g/L' },
          referenceRange: [{ low: { value: 135 }, high: { value: 175 } }],
          note: [{ text: 'Repeat test ordered.' }],
          performer: [{ display: 'AHS Calgary Lab' }],
        }),
        lab('lab-2', {
          valueQuantity: { value: 120, unit: 'g/L' },
          referenceRange: [{ low: { value: 135 }, high: { value: 175 } }],
          performer: [{ display: 'AHS Edmonton Lab' }],
        }),
      ],
    };

    const insight = getLabGroupInsight(group);

    expect(insight.highCount).toBe(1);
    expect(insight.lowCount).toBe(1);
    expect(insight.abnormalCount).toBe(2);
    expect(insight.commentedCount).toBe(1);
    expect(insight.distinctPerformers).toEqual([
      'AHS Calgary Lab',
      'AHS Edmonton Lab',
    ]);
  });

  /**
   * A single observation inside a panel usually names nobody: the performer
   * sits on the DiagnosticReport carrying it. Reading only the observation left
   * the detail page reporting "Unknown source" for the very row the Labs table
   * had just credited to Ben Bora.
   */
  it('takes the performer from the linked report when the result names nobody', () => {
    const group = {
      key: 'lymphs',
      name: 'LYMPHS',
      labs: [
        lab('lab-1', {
          valueQuantity: { value: 36, unit: '%' },
        }),
      ],
    };
    const reports = new Map([
      [
        'lab-1',
        [
          {
            id: 'report-1',
            displayName: 'CBC W/AUTOMATED DIFF',
            performer: 'Ben Bora',
          },
        ],
      ],
    ]);

    expect(getLabGroupInsight(group).distinctPerformers).toEqual([]);
    expect(getLabGroupInsight(group, reports).distinctPerformers).toEqual([
      'Ben Bora',
    ]);
  });

  it('lets a result that names its own performer speak for itself', () => {
    const group = {
      key: 'hemoglobin',
      name: 'Hemoglobin',
      labs: [
        lab('lab-1', {
          valueQuantity: { value: 150, unit: 'g/L' },
          performer: [{ display: 'AHS Calgary Lab' }],
        }),
      ],
    };
    const reports = new Map([
      [
        'lab-1',
        [{ id: 'report-1', displayName: 'CBC', performer: 'Ben Bora' }],
      ],
    ]);

    expect(getLabGroupInsight(group, reports).distinctPerformers).toEqual([
      'AHS Calgary Lab',
    ]);
  });
});

describe('one status for one result', () => {
  const status = (resource: any) =>
    getLabResultDetail(lab('x', { code: { text: 'LYMPHS' }, ...resource }));

  it('says there is no range rather than "In range"', () => {
    expect(status({ valueQuantity: { value: 5 } })).toMatchObject({
      status: 'unknown',
      statusLabel: 'No range',
    });
  });

  it.each([
    [{ low: { value: 1 }, high: { value: 3 } }, 'high'],
    [{ high: { value: 3 } }, 'high'],
    [{ low: { value: 6 } }, 'low'],
    [{ text: '< 5' }, 'high'],
    [{ low: { value: 1 }, high: { value: 9 } }, 'normal'],
  ])('measures 5 against %j', (range, expected) => {
    const resource = { valueQuantity: { value: 5 }, referenceRange: [range] };
    expect(status(resource).status).toBe(expected);
    // The table asks the same question through the enrichment module.
    const document = lab('x', { code: { text: 'LYMPHS' }, ...resource });
    expect(labResultFlag(document)).toBe(expected);
  });

  it('keeps a flag the lab raised, even inside the printed range', () => {
    expect(
      status({
        valueQuantity: { value: 2 },
        referenceRange: [{ low: { value: 1 }, high: { value: 3 } }],
        interpretation: [{ coding: [{ code: 'HH' }] }],
      }).status,
    ).toBe('high');
  });
});
