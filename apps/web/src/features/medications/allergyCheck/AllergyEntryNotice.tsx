import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { useEffect, useMemo, useState } from 'react';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { isAllergyNegation } from '../../../shared/utils/allergyNegation';
import { useMedicationsData } from '../hooks/useMedicationsData';
import { FormSheet } from '../../../shared/components/FormSheet';
import { AllergyCheckDetails, Names } from './AllergyCheckDetails';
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

  const [open, setOpen] = useState(false);

  const result = useMemo(() => {
    const typed = { id: 'typed', name: name.trim(), names: [name] };
    if (!data || typed.name.length < 3) return undefined;
    // "No known penicillin allergy" names one, to say it is not there.
    if (adding === 'allergy' && isAllergyNegation({}, typed.name))
      return undefined;
    return adding === 'medication'
      ? checkAllergies(currentAllergies(allergyDocs).allergies, [typed], data)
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
        );
  }, [adding, allergyDocs, data, items, name]);

  // Named by what is already recorded; what is being typed is right there.
  const clashes = [
    ...new Set(
      (result?.findings ?? []).flatMap(({ medication, matches }) =>
        adding === 'allergy'
          ? [medication.name]
          : matches.flatMap((match) => match.allergies.map((a) => a.name)),
      ),
    ),
  ];

  return (
    // The live region has to exist before it has something to say.
    <div role="status" className={clashes.length > 0 ? '' : 'sr-only'}>
      {clashes.length > 0 && result && data && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-700" />
          <div className="min-w-0 text-sm text-gray-800">
            <p className="break-words font-semibold text-gray-900">
              {adding === 'medication'
                ? t('May not go with your allergy:')
                : t('May not go with:')}{' '}
              <Names names={clashes} separator=", " />
            </p>
            <p className="mt-0.5">
              {t('You can still save it. Ask a pharmacist or clinician.')}{' '}
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                className="text-primary-700 relative font-semibold underline underline-offset-2 after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']"
              >
                {t('See why')}
              </button>
            </p>
          </div>
          <FormSheet
            open={open}
            title={t('Allergy check')}
            onRequestClose={() => setOpen(false)}
            closeLabel={t('Close')}
            narrow
          >
            <AllergyCheckDetails result={result} data={data} />
          </FormSheet>
        </div>
      )}
    </div>
  );
}
