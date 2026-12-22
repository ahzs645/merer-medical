import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router-dom';

import {
  type AllergyToCheck,
  checkAllergies,
} from './allergyCheck/checkAllergies';
import type { DrugAllergyData } from './allergyCheck/drugAllergyData';
import { isBeingTaken } from './allergyCheck/useAllergyCheck';
import { MedicationSafetyCard } from './MedicationSafetyCard';
import type { MedicationViewItem } from './medicationViewModel';

type Props = ComponentProps<typeof MedicationSafetyCard>;

const data: DrugAllergyData = JSON.parse(
  readFileSync(
    join(__dirname, '../../assets/drug-allergy/drug-allergy.json'),
    'utf8',
  ),
);

const interactionsOff = {
  enabled: false,
  status: 'idle',
  interactions: [],
  unchecked: [],
  bundleStatus: { installed: false },
} as unknown as Props['interactions'];

const show = (
  allergies: Array<Partial<AllergyToCheck> & { name: string }>,
  medications: string[],
  props: Partial<Props> = {},
) => {
  const recorded = allergies.map((a) => ({
    id: a.name,
    names: [a.name],
    ...a,
  }));
  render(
    <MemoryRouter>
      <MedicationSafetyCard
        allergies={recorded}
        negationCount={0}
        interactions={interactionsOff}
        allergyCheck={{
          status: 'success',
          data,
          retry: jest.fn(),
          result: checkAllergies(
            recorded,
            medications.map((name) => ({ id: name, name, names: [name] })),
            data,
          ),
        }}
        {...props}
      />
    </MemoryRouter>,
  );
  return screen.getByRole('region', { name: 'Allergies and safety checks' });
};

/** What it reads as, with line breaks and doubled spaces gone. */
const textOf = (element: HTMLElement) =>
  (element.textContent ?? '').replace(/\s+/g, ' ');

const openSheet = (button: string) => {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(button) }));
  return screen.getByRole('dialog');
};

describe('MedicationSafetyCard', () => {
  it('names what came up, and keeps the reasons for the sheet', () => {
    const card = show(
      [{ name: 'Penicillin G', reaction: 'Hives' }],
      ['Amoxicillin 500 mg', 'Cephalexin 500 mg'],
    );
    expect(textOf(card)).toMatch(/Allergies: Penicillin G \(Hives\)/);
    expect(textOf(card)).toMatch(
      /May not go with your allergies ?Amoxicillin 500 mg ?Cephalexin 500 mg/,
    );
    expect(textOf(card)).not.toMatch(/It is one of the penicillins/);

    const sheet = openSheet('See why');
    expect(textOf(sheet)).toMatch(/Do not stop or change a medication/);
    const [family, related] = within(sheet).getAllByRole('listitem');
    expect(textOf(family)).toMatch(
      /Contains amoxicillin\. It is one of the penicillins\./,
    );
    expect(textOf(family)).toMatch(
      /Your recorded allergy: Penicillin G \(Hives\)/,
    );
    expect(textOf(related)).toMatch(
      /The label for cephalexin mentions people with this allergy\./,
    );
    expect(textOf(related)).toMatch(
      /up to 10% of patients with a history of penicillin/,
    );
    expect(within(related).getByRole('link').getAttribute('href')).toMatch(
      /^https:\/\/dailymed\.nlm\.nih\.gov\/.*setid=[0-9a-f-]{36}$/,
    );
  });

  it('counts the names that do not fit, the direct match first', () => {
    const card = show(
      [{ name: 'Penicillin' }, { name: 'Ibuprofen' }],
      ['Amoxicillin', 'Cephalexin', 'Cefuroxime', 'Ampicillin', 'Advil'],
    );
    expect(textOf(card)).toMatch(/allergies ?Advil.*2 more/);
  });

  it('says on the page what could not be checked, and why it matters inside', () => {
    const card = show(
      [{ name: 'Penicillin' }, { name: 'LATEX' }],
      ['Metformin', 'Grandma’s tonic'],
    );
    expect(textOf(card)).toMatch(/No allergy match found/);
    expect(textOf(card)).toMatch(/Could not check: LATEX, Grandma’s tonic/);

    const sheet = textOf(openSheet('No allergy match'));
    expect(sheet).toMatch(/That does not prove they are safe for you/);
    expect(sheet).toMatch(/Allergies this check has no rules for: LATEX/);
    expect(sheet).toMatch(/Medications it does not recognize: Grandma’s tonic/);
  });

  it('does not claim "no match" when nothing could be compared', () => {
    const card = show([{ name: 'LATEX' }], ['Metformin']);
    expect(textOf(card)).toMatch(/could not be checked against your allergies/);
    expect(textOf(card)).not.toMatch(/No allergy match/);
  });

  it('says nothing was checked when it cannot load, and offers to retry', () => {
    const retry = jest.fn();
    const card = show([{ name: 'Penicillin' }], [], {
      allergyCheck: { status: 'error', retry },
    });
    expect(textOf(card)).toMatch(/were not checked against your allergies/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('tells no recorded allergies apart from recorded as none', () => {
    expect(textOf(show([], ['Metformin']))).toMatch(
      /none recorded, so your medications are not checked/,
    );
    expect(screen.getByRole('link', { name: 'Add an allergy' })).toBeTruthy();
  });

  it('does not ask for an allergy when a source says there are none', () => {
    const card = show([], ['Metformin'], { negationCount: 2 });
    expect(textOf(card)).toMatch(/your records say you have none/);
    expect(screen.queryByRole('link', { name: 'Add an allergy' })).toBeNull();
  });

  it('keeps an interaction on the page and its explanation in the sheet', () => {
    const interactions = {
      enabled: true,
      status: 'success',
      bundleStatus: { installed: true },
      unchecked: ['Grandma’s tonic'],
      interactions: [
        {
          id: 'x',
          severity: 'major',
          drugs: ['warfarin', 'aspirin'],
          medications: ['Coumadin', 'Aspirin 81 mg'],
          description: 'Raises the risk of bleeding.',
        },
      ],
    } as unknown as Props['interactions'];
    const card = show([], ['Coumadin'], { interactions });
    expect(textOf(card)).toMatch(/May not go together ?Coumadin \+ Aspirin/);
    expect(textOf(card)).toMatch(/Could not check: Grandma’s tonic/);
    expect(textOf(card)).not.toMatch(/bleeding/);

    const sheet = textOf(openSheet('See why'));
    expect(sheet).toMatch(/Major/);
    expect(sheet).toMatch(/Raises the risk of bleeding/);
  });

  it('says so when interactions are not checked at all', () => {
    expect(textOf(show([], ['Metformin']))).toMatch(
      /Not checked for interactions with each other/,
    );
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
