import { Link } from 'react-router-dom';

import { Routes as AppRoutes } from '../../../Routes';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { useMedicationsData } from '../hooks/useMedicationsData';
import { useAllergyCheck } from './useAllergyCheck';

/** On the Allergies page: only that something came up, and where to read it. */
export function AllergyCheckNote() {
  const { t } = useInterfaceLanguage();
  const { allergies, items } = useMedicationsData({
    query: '',
    selectedFilter: 'all',
  });
  const { result } = useAllergyCheck(allergies, items);
  const count = result?.findings.length ?? 0;
  if (count === 0) return null;

  return (
    <p className="rounded-md bg-amber-50 px-3 py-2.5 text-sm text-gray-900 ring-1 ring-amber-300">
      {t(
        count === 1
          ? '{count} medication may not go with an allergy recorded here.'
          : '{count} medications may not go with an allergy recorded here.',
      ).replace('{count}', `${count}`)}{' '}
      <Link
        to={AppRoutes.Medications}
        className="font-semibold text-primary-700 underline underline-offset-2"
      >
        {t('See the allergy check')}
      </Link>
    </p>
  );
}
