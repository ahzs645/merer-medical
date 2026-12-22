import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { OdontogramToothStatus } from '../types';
import { ToothChartPanel } from './ToothChartPanel';

const needs = (tooth: string) =>
  ({
    tooth,
    actionLevel: 'active',
    activeRecords: [{ id: tooth, title: `Finding ${tooth}` }],
    plannedRecords: [],
  }) as unknown as OdontogramToothStatus;

const chart = () =>
  render(
    <MemoryRouter>
      <ToothChartPanel
        recordsByTooth={new Map()}
        statuses={[needs('14'), needs('19'), needs('30')]}
      />
    </MemoryRouter>,
  );
const side = (name: RegExp) =>
  screen.getByRole('button', { name }).getAttribute('aria-pressed');

describe('ToothChartPanel on a phone', () => {
  it('opens on the side with more to look at, and counts both', () => {
    chart();
    expect(side(/^Your left.*2$/)).toBe('true');
    expect(side(/^Your right.*1$/)).toBe('false');
  });

  it('turns to the side of a tooth picked from the list', () => {
    chart();
    fireEvent.click(screen.getByText('Finding 30'));
    expect(side(/^Your right/)).toBe('true');
  });

  it('never mirrors the mouth with the reading direction', () => {
    chart();
    expect(
      screen
        .getByRole('button', { name: /^Tooth 14,/ })
        .closest('[dir]')
        ?.getAttribute('dir'),
    ).toBe('ltr');
  });
});
