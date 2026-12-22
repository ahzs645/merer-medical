import { BundleEntry, CarePlan } from 'fhir/r2';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { Routes as AppRoutes } from '../../../Routes';
import { SummaryListCard } from './SummaryListCard';

export function CarePlanListCard({
  items,
}: {
  items: ClinicalDocument<BundleEntry<CarePlan>>[];
}) {
  const { t } = useInterfaceLanguage();
  const names = (list?: { display?: string }[]) =>
    (list ?? []).flatMap((entry) => entry.display?.trim() ?? []).join(', ');

  return (
    <SummaryListCard
      title={t('Care plans')}
      to={AppRoutes.CarePlans}
      rows={items
        .filter((item) => item.data_record.raw.resource?.goal?.length)
        .map((item) => ({
          id: item.id,
          title:
            item.metadata?.display_name ||
            names(item.data_record.raw.resource?.addresses) ||
            names(item.data_record.raw.resource?.goal) ||
            t('Care plan'),
        }))}
    />
  );
}
