import { render, screen } from '@testing-library/react';

import { OptometryRecord } from '../types';
import { EyeMetricsPanel } from './EyeMetricsPanel';

const record = (over: Partial<OptometryRecord>) =>
  ({
    id: 'one',
    kind: 'iop',
    title: 'Intraocular pressure',
    date: '2026-04-08',
    metrics: {},
    ...over,
  }) as OptometryRecord;

describe('EyeMetricsPanel', () => {
  it('names the eye each reading is for, not the eye guessed for the record', () => {
    render(
      <EyeMetricsPanel
        records={[
          record({ laterality: 'OD', metrics: { 'OD IOP': 17, 'OS IOP': 18 } }),
        ]}
      />,
    );

    expect(screen.getAllByText('Right eye')).toHaveLength(1);
    expect(screen.getByText('IOP 17')).toBeTruthy();
    expect(screen.getByText('Left eye')).toBeTruthy();
    expect(screen.getByText('IOP 18')).toBeTruthy();
  });

  it('keeps the eye of a reading that does not say one itself', () => {
    render(
      <EyeMetricsPanel
        records={[record({ laterality: 'OS', summary: '16 mmHg' })]}
      />,
    );

    expect(screen.getByText(/Left eye/)).toBeTruthy();
    expect(screen.getByText('16 mmHg')).toBeTruthy();
  });
});
