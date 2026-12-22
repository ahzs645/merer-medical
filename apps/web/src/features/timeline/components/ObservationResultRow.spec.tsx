/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';

import { ObservationResultRow } from './ObservationResultRow';

const lab = (id: string, date: string, value: number) =>
  ({
    id,
    get: () => date,
    data_record: {
      raw: {
        resource: {
          resourceType: 'Observation',
          valueQuantity: { value, unit: 'g/dL' },
        },
      },
    },
    metadata: { id, date, display_name: 'Hemoglobin', loinc_coding: ['718-7'] },
  }) as any;
const newest = lab('new', '2026-02-01T12:00:00.000Z', 15.9);
const mockLabs = [newest, lab('old', '2020-02-01T12:00:00.000Z', 9.1)];

jest.mock('../../../app/providers/RxDbProvider', () => ({
  useRxDb: () => mockDb,
}));
jest.mock('../../../app/providers/UserProvider', () => ({
  useUser: () => ({ id: 'user-1' }),
}));
jest.mock('../../summary/hooks/useSummaryPagePreferences', () => ({
  useSummaryPagePreferences: () => undefined,
}));
jest.mock('./HistoricalRelatedLabsChart', () => ({
  __esModule: true,
  default: () => null,
}));
const mockQuery: any = {
  where: () => mockQuery,
  eq: () => mockQuery,
  in: () => mockQuery,
  sort: () => mockQuery,
  exec: async () => mockLabs,
};
const mockDb = { clinical_documents: { find: () => mockQuery } };

it('shows each past date with the value from that date', async () => {
  render(<ObservationResultRow item={newest} />);
  fireEvent.click(
    (await screen.findByTitle(/Sparkline/)).closest('button') as HTMLElement,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Show as a list' }));

  // The newest was printed beside every date, 2020's included.
  expect(screen.getByText('9.1 g/dL')).toBeTruthy();
  expect(screen.getByText('15.9 g/dL')).toBeTruthy();
});
