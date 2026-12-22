import { isManualRecord } from '../../../shared/utils/manualRecordUtils';
import { ManualRecordActions } from '../../manual-entry/ManualRecordActions';
import { DentalRecord } from '../types';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';
import { RecordTitleLink } from './RecordTitleLink';

export function DentalCleaningHistoryPanel({
  records,
}: {
  records: DentalRecord[];
}) {
  const { t } = useInterfaceLanguage();
  const cleanings = records
    .filter((record) => record.kind === 'cleaning')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            {t('Cleaning history')}
          </h2>
        </div>
        <span className="text-sm font-medium text-gray-600">
          {t('{count} visits').replace('{count}', `${cleanings.length}`)}
        </span>
      </div>
      {cleanings.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {cleanings.map((record) => (
            <article key={record.id} className="rounded-md bg-gray-50 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-gray-900">
                  <RecordTitleLink record={record} />
                </h3>
                <span className="shrink-0 text-xs text-gray-600">
                  {formatRecordDate(record.date, t('Undated'))}
                </span>
              </div>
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
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-gray-600">
          {t(
            'Dental cleanings and hygiene recalls will appear here when synced or added.',
          )}
        </p>
      )}
    </section>
  );
}
