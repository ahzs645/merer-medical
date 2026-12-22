import { useState } from 'react';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { EYE_LABELS, OPTOMETRY_KIND_LABELS } from '../utils/optometryLabels';
import { isManualRecord } from '../../../shared/utils/manualRecordUtils';
import { ManualRecordActions } from '../../manual-entry/ManualRecordActions';
import { OptometryRecord } from '../types';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';

const SHOWN = 12;

export function OcularRecordsPanel({
  records,
}: {
  records: OptometryRecord[];
}) {
  const { t } = useInterfaceLanguage();
  const [showAll, setShowAll] = useState(false);
  const timeline = records.filter(
    (record) =>
      ![
        'prescription',
        'refraction',
        'visualAcuity',
        'iop',
        'surgery',
      ].includes(record.kind) && record.kind !== 'checkup',
  );

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <h2 className="text-base font-semibold text-gray-900">
        {t('Eye conditions, reports and documents')}
      </h2>
      {timeline.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {(showAll ? timeline : timeline.slice(0, SHOWN)).map((record) => (
            <article key={record.id} className="rounded-md bg-gray-50 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-gray-900">
                  <bdi>{record.title}</bdi>
                </h3>
                <span className="shrink-0 text-xs text-gray-600">
                  {formatRecordDate(record.date, '')}
                </span>
              </div>
              <p className="text-xs text-gray-600">
                {[
                  t(OPTOMETRY_KIND_LABELS[record.kind]),
                  record.laterality && t(EYE_LABELS[record.laterality]),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {record.summary && (
                <p className="mt-1 line-clamp-2 text-sm text-gray-700">
                  <bdi>{record.summary}</bdi>
                </p>
              )}
              {isManualRecord(record.document) && (
                <ManualRecordActions item={record.document} />
              )}
            </article>
          ))}
          {timeline.length > SHOWN && (
            <button
              type="button"
              onClick={() => setShowAll(!showAll)}
              aria-expanded={showAll}
              className="text-primary-700 min-h-9 text-start text-sm font-semibold"
            >
              {showAll
                ? t('Show fewer')
                : t('Show all {count}').replace(
                    '{count}',
                    `${timeline.length}`,
                  )}
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-gray-600">
          {t(
            'Nothing here yet. Records appear once synced, imported or added.',
          )}
        </p>
      )}
    </section>
  );
}
