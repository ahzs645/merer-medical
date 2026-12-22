import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { useEffect, useMemo, useState } from 'react';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { isAllergyNegation } from '../../../shared/utils/allergyNegation';
import { useMedicationsData } from '../hooks/useMedicationsData';
import { AllergyMatchText } from './AllergyCheckPanel';
import { checkAllergies } from './checkAllergies';
import { currentAllergies } from './currentAllergies';
import { type DrugAllergyData, loadDrugAllergyData } from './drugAllergyData';
import { isBeingTaken } from './useAllergyCheck';

/**
 * Says so while a medication or an allergy is being typed, if it clashes with
 * what is already recorded. It never blocks saving: the record should show what
 * is true, and the person may already have talked it over.
 */
export function AllergyEntryNotice({
  adding,
  name,
}: {
  adding: 'medication' | 'allergy';
  name: string;
}) {
  const { t } = useInterfaceLanguage();
  const { allergies: allergyDocs, items } = useMedicationsData({
    query: '',
    selectedFilter: 'all',
  });
  const [data, setData] = useState<DrugAllergyData>();

  useEffect(() => {
    let cancelled = false;
    // If it cannot load, the Medications page is where that is said.
    loadDrugAllergyData().then(
      (loaded) => !cancelled && setData(loaded),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const findings = useMemo(() => {
    const typed = { id: 'typed', name: name.trim(), names: [name] };
    if (!data || typed.name.length < 3) return [];
    // "No known penicillin allergy" names one, to say it is not there.
    if (adding === 'allergy' && isAllergyNegation({}, typed.name)) return [];
    return adding === 'medication'
      ? checkAllergies(currentAllergies(allergyDocs).allergies, [typed], data)
          .findings
      : checkAllergies(
          [typed],
          items
            .filter((item) => isBeingTaken(item))
            .map((item) => ({
              id: item.id,
              name: item.name,
              names: [item.name, item.rxNorm?.display ?? ''],
            })),
          data,
        ).findings;
  }, [adding, allergyDocs, data, items, name]);

  return (
    // The live region has to exist before it has something to say.
    <div role="status" className={findings.length > 0 ? '' : 'sr-only'}>
      {findings.length > 0 && data && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3">
          <p className="flex items-start gap-2 text-sm font-semibold text-gray-900">
            <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            {adding === 'medication'
              ? t('This may not go with an allergy you have recorded.')
              : t('You have a medication recorded that may not go with this.')}
          </p>
          {findings.map(({ medication, matches }) => (
            <div key={medication.id} className="mt-2">
              {adding === 'allergy' && (
                <p className="break-words text-sm font-semibold text-gray-900">
                  <bdi>{medication.name}</bdi>
                </p>
              )}
              {matches.map((match, index) => (
                <AllergyMatchText key={index} match={match} data={data} />
              ))}
            </div>
          ))}
          <p className="mt-2 text-sm text-gray-800">
            {t('You can still save it. Ask a pharmacist or clinician.')}
          </p>
        </div>
      )}
    </div>
  );
}
