import { Link } from 'react-router-dom';

import { Routes as AppRoutes } from '../../../Routes';
import { isManualRecord } from '../../../shared/utils/manualRecordUtils';
import { ManualRecordActions } from '../../manual-entry/ManualRecordActions';
import { DentalRecord } from '../types';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';
import { RecordTitleLink } from './RecordTitleLink';

export function OrthodonticPanel({ records }: { records: DentalRecord[] }) {
  const { t } = useInterfaceLanguage();
  const orthodonticRecords = records
    .filter((record) => record.kind === 'orthodontic')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            {t('Orthodontics')}
          </h2>
        </div>
        <Link
          to={`${AppRoutes.AddRecord}?specialty=dental&dental=orthodonticAssessment`}
          className="inline-flex min-h-9 shrink-0 items-center text-sm font-semibold text-primary-700 hover:text-primary-900"
        >
          {t('Add ortho record')}
        </Link>
      </div>
      {orthodonticRecords.length > 0 ? (
        <div className="mt-3 grid gap-2 lg:grid-cols-2">
          {orthodonticRecords.map((record) => {
            // How far along it is. The rest is on the record's own page.
            const facts = [
              record.details?.alignerCurrent &&
                record.details?.alignerTotal &&
                `${t('Aligner')}: ${record.details.alignerCurrent}/${record.details.alignerTotal}`,
              record.details?.nextVisit &&
                `${t('Next visit')}: ${record.details.nextVisit}`,
            ].filter(Boolean);
            return (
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
                {facts.length > 0 && (
                  <p className="mt-1 text-xs text-gray-600">
                    {facts.join(' · ')}
                  </p>
                )}
                {isManualRecord(record.document) && (
                  <ManualRecordActions item={record.document} />
                )}
              </article>
            );
          })}
        </div>
      ) : (
        // Tiles naming each category, with nothing behind them, read as
        // buttons that did nothing.
        <p className="mt-3 text-sm leading-6 text-gray-600">
          {t(
            'No orthodontic records yet. Assessments, brace or aligner visits and retainers will be listed here.',
          )}
        </p>
      )}
    </section>
  );
}
