import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';

import type { MedicationViewItem } from '../medicationViewModel';
import { AllergyCheckPanel } from './AllergyCheckPanel';
import { type AllergyToCheck, checkAllergies } from './checkAllergies';
import type { DrugAllergyData } from './drugAllergyData';
import { type AllergyCheckState, isBeingTaken } from './useAllergyCheck';

const data: DrugAllergyData = JSON.parse(
  readFileSync(
    join(__dirname, '../../../assets/drug-allergy/drug-allergy.json'),
    'utf8',
  ),
);

const show = (
  allergies: Array<Partial<AllergyToCheck> & { name: string }>,
  medications: string[],
) => {
  const check: AllergyCheckState = {
    status: 'success',
    data,
    retry: jest.fn(),
    result: checkAllergies(
      allergies.map((a) => ({ id: a.name, names: [a.name], ...a })),
      medications.map((name) => ({ id: name, name, names: [name] })),
      data,
    ),
  };
  render(<AllergyCheckPanel check={check} />);
  return screen.getByRole('region', { name: 'Allergy check' });
};

/** What it reads as, with line breaks and doubled spaces gone. */
const textOf = (element: HTMLElement) =>
  (element.textContent ?? '').replace(/\s+/g, ' ');

describe('AllergyCheckPanel', () => {
  it('says why, with the reaction and what the label says', () => {
    const panel = show(
      [{ name: 'Penicillin G', reaction: 'Hives' }],
      ['Amoxicillin 500 mg', 'Cephalexin 500 mg'],
    );
    const [family, related] = within(panel).getAllByRole('listitem');
    expect(textOf(family)).toMatch(/Same family/);
    expect(textOf(family)).toMatch(
      /Contains amoxicillin\. It is one of the penicillins\./,
    );
    expect(textOf(family)).toMatch(
      /Your recorded allergy: Penicillin G \(Hives\)/,
    );
    expect(textOf(related)).toMatch(/Label warning/);
    expect(textOf(related)).toMatch(
      /The label for cephalexin mentions people with this allergy\./,
    );
    expect(textOf(related)).toMatch(
      /up to 10% of patients with a history of penicillin/,
    );
    expect(within(related).getByRole('link').getAttribute('href')).toMatch(
      /^https:\/\/dailymed\.nlm\.nih\.gov\/.*setid=[0-9a-f-]{36}$/,
    );
    expect(textOf(panel)).toMatch(/Do not stop or change a medication/);
  });

  it('does not call the rest safe, and names what it could not check', () => {
    const panel = show(
      [{ name: 'Penicillin' }, { name: 'LATEX' }],
      ['Metformin', 'Grandma’s tonic'],
    );
    expect(textOf(panel)).toMatch(/That does not prove they are safe for you/);
    expect(textOf(panel)).toMatch(
      /Allergies this check has no rules for: LATEX/,
    );
    expect(textOf(panel)).toMatch(
      /Medications it does not recognize: Grandma’s tonic/,
    );
  });

  it('does not claim "no match" when nothing could be compared', () => {
    const panel = show([{ name: 'LATEX' }], ['Metformin']);
    expect(textOf(panel)).toMatch(/Nothing here could be checked\./);
    expect(textOf(panel)).not.toMatch(/No match/);
  });

  it('says nothing was checked when it cannot load, and offers to retry', () => {
    const retry = jest.fn();
    render(<AllergyCheckPanel check={{ status: 'error', retry }} />);
    expect(
      screen.getByText(/were not checked against your allergies/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});

describe('isBeingTaken', () => {
  const item = (fields: Partial<MedicationViewItem>) =>
    ({ status: 'active', ...fields }) as MedicationViewItem;
  const now = new Date(2026, 5, 10, 15);

  it.each([
    [{}, true],
    [{ status: 'intended' as const }, true],
    [{ status: 'stopped' as const }, false],
    // A ten-day course that ends next week is being taken today.
    [{ stopDate: '2026-06-15' }, true],
    [{ stopDate: '2026-06-01' }, false],
  ])('%j → %s', (fields, expected) => {
    expect(isBeingTaken(item(fields), now)).toBe(expected);
  });
});
