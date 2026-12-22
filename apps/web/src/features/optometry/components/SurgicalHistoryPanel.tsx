import { Disclosure } from '../../../shared/components/Disclosure';
import { ScissorsIcon } from '@heroicons/react/24/outline';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { isManualRecord } from '../../../shared/utils/manualRecordUtils';
import { ManualRecordActions } from '../../manual-entry/ManualRecordActions';
import { OptometryRecord } from '../types';
import { SurgeryDetail, buildSurgeryList } from '../utils/surgeryRecords';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';

export function SurgicalHistoryPanel({
  records,
}: {
  records: OptometryRecord[];
}) {
  const { t } = useInterfaceLanguage();
  const surgeries = buildSurgeryList(records);

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-gray-900">
            <ScissorsIcon className="h-5 w-5" />
            <h2 className="text-base font-semibold">{t('Surgical history')}</h2>
          </div>
        </div>
      </div>

      {surgeries.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {surgeries.map((surgery) => (
            <SurgeryCard key={surgery.id} surgery={surgery} />
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-gray-600">
          {t(
            'No eye surgeries yet. They appear here once synced, imported or added.',
          )}
        </p>
      )}
    </section>
  );
}

function SurgeryCard({ surgery }: { surgery: SurgeryDetail }) {
  const { t } = useInterfaceLanguage();
  const chips = [
    surgery.laserPlatform && {
      label: t('Laser'),
      value: surgery.laserPlatform,
    },
    surgery.opticalZone && {
      label: t('Optical zone'),
      value: `${surgery.opticalZone} mm`,
    },
    surgery.ablationDepth && {
      label: t('Ablation'),
      value: `${surgery.ablationDepth} µm`,
    },
    surgery.flapThickness && {
      label: t('Flap'),
      value: `${surgery.flapThickness} µm`,
    },
    surgery.iolModel && { label: t('IOL'), value: surgery.iolModel },
    surgery.iolPower && {
      label: t('IOL power'),
      value: `${surgery.iolPower} D`,
    },
    surgery.targetRefraction && {
      label: t('Target'),
      value: surgery.targetRefraction,
    },
  ].filter(Boolean) as Array<{ label: string; value: string }>;

  return (
    <article className="rounded-md bg-gray-50 p-3 ring-1 ring-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-gray-900">
            {surgery.title}
          </h3>
          {surgery.surgeryType && (
            <span className="text-xs text-gray-600">{surgery.surgeryType}</span>
          )}
          {surgery.eye && (
            <span className="text-xs text-gray-600">{surgery.eye}</span>
          )}
        </div>
        <span className="text-xs font-medium text-gray-500">
          {formatRecordDate(surgery.date, t('Undated'))}
        </span>
      </div>

      {surgery.surgeon && (
        <p className="mt-0.5 text-xs text-gray-500">{surgery.surgeon}</p>
      )}

      {(surgery.outcome || surgery.complications) && (
        <p className="mt-2 text-sm text-gray-700">
          {[
            surgery.outcome && `${t('Outcome')}: ${surgery.outcome}`,
            surgery.complications &&
              `${t('Complications')}: ${surgery.complications}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      {surgery.summary && (
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-gray-700">
          {surgery.summary}
        </p>
      )}

      {surgery.followUp && (
        <p className="mt-1 text-xs text-gray-500">
          {t('Follow-up')}: {surgery.followUp}
        </p>
      )}

      {chips.length > 0 && (
        <Disclosure title={t('Technical details')} className="mt-1">
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            {chips.map((chip) => (
              <div key={chip.label} className="flex gap-2">
                <dt className="text-gray-600">{chip.label}</dt>
                <dd className="text-gray-900">{chip.value}</dd>
              </div>
            ))}
          </dl>
        </Disclosure>
      )}

      {isManualRecord(surgery.document) && (
        <ManualRecordActions item={surgery.document} />
      )}
    </article>
  );
}
