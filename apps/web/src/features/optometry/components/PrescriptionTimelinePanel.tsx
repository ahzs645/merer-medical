import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { isManualRecord } from '../../../shared/utils/manualRecordUtils';
import { ManualRecordActions } from '../../manual-entry/ManualRecordActions';
import { OptometryRecord } from '../types';
import {
  PrescriptionTimelineEntry,
  buildPrescriptionTimeline,
} from '../utils/prescriptionTimeline';
import { EyeRxTable } from './EyeRxTable';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';

const classBadge = {
  glasses: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  contacts: 'bg-teal-50 text-teal-700 ring-teal-200',
};

export function PrescriptionTimelinePanel({
  records,
}: {
  records: OptometryRecord[];
}) {
  const { t } = useInterfaceLanguage();
  // The current ones are shown in full above this.
  const timeline = buildPrescriptionTimeline(records).filter(
    (entry) => !entry.isCurrent,
  );
  if (timeline.length === 0) return null;

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <h2 className="text-base font-semibold text-gray-900">
        {t('Earlier prescriptions')}
      </h2>
      <ol className="mt-4">
        {timeline.map((entry, index) => (
          <TimelineRow
            key={entry.id}
            entry={entry}
            isLast={index === timeline.length - 1}
          />
        ))}
      </ol>
    </section>
  );
}

function TimelineRow({
  entry,
  isLast,
}: {
  entry: PrescriptionTimelineEntry;
  isLast: boolean;
}) {
  const { t } = useInterfaceLanguage();

  return (
    <li className="relative flex gap-3 pb-4">
      {/* timeline rail */}
      <div className="flex flex-col items-center">
        <span className="mt-1 h-3 w-3 shrink-0 rounded-full bg-gray-300 ring-2 ring-white" />
        {!isLast && <span className="w-px flex-1 bg-gray-200" />}
      </div>

      <div className="min-w-0 flex-1 rounded-md bg-gray-50 p-3 ring-1 ring-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-gray-900">
              {entry.title}
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase ring-1 ${classBadge[entry.rxClass]}`}
            >
              {t(entry.rxClass)}
            </span>
          </div>
          <span className="text-xs font-medium text-gray-500">
            {formatRecordDate(entry.date, t('Undated'))}
          </span>
        </div>

        {(entry.product || entry.prescriber) && (
          <p className="mt-0.5 text-xs text-gray-500">
            {[entry.product, entry.prescriber].filter(Boolean).join(' · ')}
          </p>
        )}

        <EyeRxTable
          od={entry.od}
          os={entry.os}
          odDelta={entry.odDelta}
          osDelta={entry.osDelta}
        />

        {isManualRecord(entry.document) && (
          <ManualRecordActions item={entry.document} />
        )}
      </div>
    </li>
  );
}
