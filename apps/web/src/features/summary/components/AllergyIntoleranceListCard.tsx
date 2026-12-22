import { AllergyIntolerance, BundleEntry } from 'fhir/r2';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { Routes as AppRoutes } from '../../../Routes';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';
import {
  fhirPathFirst,
  fhirPathValues,
} from '../../../shared/utils/fhirPathValues';
import { SummaryListCard } from './SummaryListCard';

function getAllergyText(
  item: ClinicalDocument<BundleEntry<AllergyIntolerance>>,
) {
  // Was `(substance.text | code.text)`: the first of either.
  const resource = item.data_record.raw.resource;
  return (
    fhirPathFirst<string>(resource, 'substance.text') ??
    fhirPathFirst<string>(resource, 'code.text')
  );
}

function getAllergyReactions(
  item: ClinicalDocument<BundleEntry<AllergyIntolerance>>,
) {
  return fhirPathValues(
    item.data_record.raw.resource,
    'reaction.manifestation.text',
  ) as string[];
}

export function AllergyIntoleranceListCard({
  items,
}: {
  items: ClinicalDocument<BundleEntry<AllergyIntolerance>>[];
}) {
  const { t } = useInterfaceLanguage();
  return (
    <SummaryListCard
      title={t('Allergies')}
      to={AppRoutes.Allergies}
      // Every one of them: an allergy left off the summary is one missed.
      limit={items.length}
      rows={items.map((item) => ({
        id: item.id,
        title: getAllergyText(item) || item.metadata?.display_name,
        detail: getAllergyReactions(item).join(', '),
        date: formatRecordDate(item.metadata?.date, ''),
      }))}
    />
  );
}
