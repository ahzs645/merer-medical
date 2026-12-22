import { recordFacts } from './recordFacts';

describe('recordFacts', () => {
  it('says what a referral holds and leaves the plumbing out', () => {
    expect(
      recordFacts(
        {
          resourceType: 'ServiceRequest',
          id: 'abc',
          status: 'active',
          intent: 'order',
          subject: { reference: 'Patient/1' },
          code: { text: 'Cardiology' },
          requester: { display: 'Dr. Lee' },
          performer: [{ reference: 'Practitioner/9' }],
          authoredOn: '2026-02-03',
          note: [{ text: 'Chest pain on exertion' }],
        },
        'Cardiology',
      ),
    ).toEqual([
      { label: 'Status', value: 'Active' },
      { label: 'Requested by', value: 'Dr. Lee' },
      { label: 'Requested on', value: 'Feb 3, 2026' },
      { label: 'Notes', value: 'Chest pain on exertion' },
    ]);
  });

  it('reads nested targets, periods and partial dates', () => {
    expect(
      recordFacts({
        target: [
          {
            measure: { text: 'Hemoglobin A1c' },
            detailQuantity: { value: 7, unit: '%' },
          },
        ],
        period: { start: '2026-01-01', end: '2026-03-01' },
        startDate: '2025',
      }),
    ).toEqual([
      { label: 'Target', value: 'Hemoglobin A1c · 7 %' },
      { label: 'Dates', value: 'Jan 1, 2026 – Mar 1, 2026' },
      { label: 'Started', value: '2025' },
    ]);
  });

  it('says one day once, and keeps two roles held by one person', () => {
    expect(
      recordFacts({
        date: '2026-03-20',
        issued: '2026-03-20',
        requester: { display: 'Dr. Lee' },
        performer: { display: 'Dr. Lee' },
      }),
    ).toEqual([
      { label: 'Date', value: 'Mar 20, 2026' },
      { label: 'Requested by', value: 'Dr. Lee' },
      { label: 'Performed by', value: 'Dr. Lee' },
    ]);
  });

  it('copes with nothing', () => {
    expect(recordFacts(undefined)).toEqual([]);
  });
});
