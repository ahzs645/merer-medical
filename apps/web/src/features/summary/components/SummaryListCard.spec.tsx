import { render, screen } from '@testing-library/react';
import { AllergyIntolerance, BundleEntry, MedicationStatement } from 'fhir/r2';
import { MemoryRouter } from 'react-router-dom';

import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { AllergyIntoleranceListCard } from './AllergyIntoleranceListCard';
import { MedicationsListCard } from './MedicationsListCard';

function documents<T>(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `record-${index}`,
    data_record: { raw: { resource: {} } },
    metadata: { display_name: `Record ${index}` },
  })) as unknown as ClinicalDocument<BundleEntry<T>>[];
}

describe('Summary cards', () => {
  it('shows a few medications and says how many there are in all', () => {
    render(
      <MemoryRouter>
        <MedicationsListCard items={documents<MedicationStatement>(7)} />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(
      screen.getByRole('link', { name: 'See all 7: Medications' }),
    ).toBeTruthy();
  });

  it('never leaves an allergy off', () => {
    render(
      <MemoryRouter>
        <AllergyIntoleranceListCard items={documents<AllergyIntolerance>(9)} />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('listitem')).toHaveLength(9);
  });
});
