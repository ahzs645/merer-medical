import { BundleEntry, MedicationStatement } from 'fhir/r2';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { Routes as AppRoutes } from '../../../Routes';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';
import { SummaryListCard } from './SummaryListCard';

export function MedicationsListCard({
  items,
}: {
  items: ClinicalDocument<BundleEntry<MedicationStatement>>[];
}) {
  const { t } = useInterfaceLanguage();
  return (
    <SummaryListCard
      title={t('Medications')}
      to={AppRoutes.Medications}
      rows={items.map((item) => ({
        id: item.id,
        title: item.metadata?.display_name,
        date: formatRecordDate(item.metadata?.date, ''),
      }))}
    />
  );
}
