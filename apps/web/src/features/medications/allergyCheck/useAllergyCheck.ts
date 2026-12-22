import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { normalizeMedicationsWithRxNorm } from '../interactions/rxnormNormalizer';
import type { MedicationViewItem } from '../medicationViewModel';
import {
  type AllergyCheckResult,
  checkAllergies,
  type MedicationToCheck,
} from './checkAllergies';
import { currentAllergies } from './currentAllergies';
import { type DrugAllergyData, loadDrugAllergyData } from './drugAllergyData';

export type AllergyCheckState = {
  status: 'loading' | 'success' | 'error';
  data?: DrugAllergyData;
  result?: AllergyCheckResult;
  retry: () => void;
};

/** An end date still to come means it is being taken until then. */
export function isBeingTaken(item: MedicationViewItem, now = new Date()) {
  if (['stopped', 'completed', 'entered-in-error'].includes(item.status)) {
    return false;
  }
  return !item.stopDate || new Date(item.stopDate) >= startOfDay(now);
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

const wordings = (item: MedicationViewItem) => [
  ...new Set(
    [
      item.name,
      item.rxNorm?.display,
      ...item.codes.map(({ display }) => display),
    ].filter((value): value is string => Boolean(value)),
  ),
];

/**
 * Compares the person's current medications with their recorded allergies. It
 * needs no setting and no network: the list ships with the app.
 */
export function useAllergyCheck(
  allergyDocs: ClinicalDocument[],
  items: MedicationViewItem[],
): AllergyCheckState {
  const [state, setState] = useState<Omit<AllergyCheckState, 'retry'>>({
    status: 'loading',
  });
  const [attempt, setAttempt] = useState(0);
  const { allergies } = useMemo(
    () => currentAllergies(allergyDocs),
    [allergyDocs],
  );

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (allergies.length === 0) return;
      setState({ status: 'loading' });
      try {
        const data = await loadDrugAllergyData();
        const current = items.filter((item) => isBeingTaken(item));
        const medications: MedicationToCheck[] = current.map((item) => ({
          id: item.id,
          name: item.name,
          names: wordings(item),
        }));
        let result = checkAllergies(allergies, medications, data);
        if (result.medicationsNotChecked.length > 0) {
          const looked = await savedIngredients(current);
          result = checkAllergies(
            allergies,
            medications.map((medication) =>
              result.medicationsNotChecked.includes(medication.name)
                ? {
                    ...medication,
                    names: [
                      ...medication.names,
                      ...(looked.get(medication.id) ?? []),
                    ],
                  }
                : medication,
            ),
            data,
          );
        }
        if (!cancelled) setState({ status: 'success', data, result });
      } catch {
        if (!cancelled) setState({ status: 'error' });
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [allergies, items, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}

/**
 * Ingredients an earlier online name lookup left on this device, for names the
 * list does not know. A failure here only means they stay unknown.
 */
async function savedIngredients(items: MedicationViewItem[]) {
  try {
    const looked = await normalizeMedicationsWithRxNorm(items, {
      allowOnlineLookup: false,
    });
    return new Map(
      looked.map(({ ingredients, isGuess }, index) => [
        items[index].id,
        isGuess ? [] : ingredients,
      ]),
    );
  } catch {
    return new Map<string, string[]>();
  }
}
