import { BundleEntry, DiagnosticReport, Observation } from 'fhir/r2';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { ObservationResultRow } from '../../timeline/components/ObservationResultRow';
import { SummaryCard } from './SummaryListCard';

export function BookmarkedListCard({
  items,
}: {
  items: ClinicalDocument<BundleEntry<DiagnosticReport | Observation>>[];
}) {
  const { t } = useInterfaceLanguage();
  if (items.length === 0) return null;

  return (
    <SummaryCard title={t('Bookmarked Labs')}>
      <div className="-mx-4">
        {items.map((item, i, arr) => (
          <ObservationResultRow
            item={item as any}
            key={item.id}
            hideBottomDivider={i === arr.length - 1}
          />
        ))}
      </div>
    </SummaryCard>
  );
}
