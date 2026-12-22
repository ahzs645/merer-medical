import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { isManualRecord } from '../../../shared/utils/manualRecordUtils';
import { ManualRecordActions } from '../../manual-entry/ManualRecordActions';
import { OptometryRecord } from '../types';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';

export function OptometryCheckupHistoryPanel({
  records,
  latestOnly = false,
}: {
  records: OptometryRecord[];
  latestOnly?: boolean;
}) {
  const { t } = useInterfaceLanguage();
  const checkups = records
    .filter((record) => record.kind === 'checkup')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, latestOnly ? 1 : undefined);
  if (latestOnly && checkups.length === 0) return null;

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            {t(latestOnly ? 'Latest eye exam' : 'Eye exams')}
          </h2>
        </div>
      </div>
      {checkups.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {checkups.map((record) => (
            <article key={record.id} className="rounded-md bg-gray-50 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-gray-900">
                  <bdi>{record.title}</bdi>
                </h3>
                <span className="shrink-0 text-xs text-gray-600">
                  {formatRecordDate(record.date)}
                </span>
              </div>
              {record.summary && (
                <p className="mt-1 text-sm text-gray-700">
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
            'No eye exams yet. They appear here once synced, imported or added.',
          )}
        </p>
      )}
    </section>
  );
}
