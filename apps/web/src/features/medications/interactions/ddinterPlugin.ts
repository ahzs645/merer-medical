import type { MedicationViewItem } from '../medicationViewModel';
import {
  findDdinterInteractionsForNormalizedMedications,
  getDdinterStatus,
} from './ddinterStore';
import { normalizeMedicationsWithRxNorm } from './rxnormNormalizer';
import type { MedicationInteractionEngine } from './types';

export const ddinterMedicationInteractionEngine: MedicationInteractionEngine = {
  id: 'ddinter',
  label: 'DDInter',
  source: 'DDInter open-access drug-drug interaction CSV bundle',
  estimatedSize: '~13.1 MB CSV download bundle',
  async checkInteractions(
    medications: MedicationViewItem[],
    { allowOnlineLookup },
  ) {
    const activeMedications = medications.filter(
      // Supplements count: St. John's wort is one of the worst offenders.
      (item) => item.group !== 'stopped' && !isStopped(item),
    );
    const normalizedMedications = await normalizeMedicationsWithRxNorm(
      activeMedications,
      { allowOnlineLookup },
    );

    return findDdinterInteractionsForNormalizedMedications(
      normalizedMedications,
    );
  },
  getBundleStatus: getDdinterStatus,
};

function isStopped(item: MedicationViewItem) {
  return (
    Boolean(item.stopDate) ||
    ['stopped', 'completed', 'entered-in-error'].includes(item.status)
  );
}
