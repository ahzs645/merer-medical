import { BundleEntry, Immunization } from 'fhir/r2';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { Routes as AppRoutes } from '../../../Routes';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';
import {
  mapImmunizationDocument,
  wasGiven,
} from '../../immunizations/utils/immunizationRecords';
import { SummaryListCard } from './SummaryListCard';

function getVaccineCode(item: ClinicalDocument<BundleEntry<Immunization>>) {
  let code = item.data_record.raw.resource?.vaccineCode?.coding?.filter((i) =>
    i.system?.endsWith('cvx'),
  )?.[0];
  if (!code) {
    code = item.data_record.raw.resource?.vaccineCode?.coding?.filter((i) =>
      i.system?.endsWith('ndc'),
    )?.[0];
  }
  return code?.code || '';
}

function groupBy<T, U>(list: T[], keyGetter: (arg: T) => U): Map<U, T[]> {
  const map = new Map();
  list.forEach((item) => {
    const key = keyGetter(item);
    const collection = map.get(key);
    if (!collection) {
      map.set(key, [item]);
    } else {
      collection.push(item);
    }
  });
  return map;
}

export function ImmunizationListCard({
  items,
}: {
  items: ClinicalDocument<BundleEntry<Immunization>>[];
}) {
  const { t } = useInterfaceLanguage();
  // A refused or withdrawn dose is not one the reader has had.
  const given = items.filter((item) => wasGiven(mapImmunizationDocument(item)));
  const groups = [...groupBy(given, getVaccineCode).values()].map((doses) => {
    const latest = doses.reduce((a, b) =>
      (b.metadata?.date ?? '') > (a.metadata?.date ?? '') ? b : a,
    );
    return { latest, count: doses.length };
  });
  groups.sort((a, b) =>
    (b.latest.metadata?.date ?? '').localeCompare(
      a.latest.metadata?.date ?? '',
    ),
  );

  return (
    <SummaryListCard
      title={t('Immunizations')}
      to={AppRoutes.Immunizations}
      rows={groups.map(({ latest, count }) => ({
        id: latest.id,
        title: latest.metadata?.display_name,
        detail:
          count > 1
            ? t('{count} doses').replace('{count}', String(count))
            : undefined,
        date: formatRecordDate(latest.metadata?.date, ''),
      }))}
    />
  );
}
