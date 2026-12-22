import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';
import { EyeLaterality, OptometryRecord } from '../types';
import { EYE_LABELS, OPTOMETRY_KIND_LABELS } from '../utils/optometryLabels';

const metricKinds = new Set(['refraction', 'visualAcuity', 'iop']);

type MetricLine = { label: string; value: string };

/**
 * A record's readings, one line per eye where the source says which eye they
 * are for: "OD sphere −2.25, OS sphere −2.00" as "Right eye: sphere −2.25".
 */
function metricLines(record: OptometryRecord): MetricLine[] {
  const byEye = new Map<EyeLaterality, string[]>();
  const rest: MetricLine[] = [];
  for (const [key, value] of Object.entries(record.metrics)) {
    const match = /^(OD|OS|OU)\b\s*(.*)$/.exec(key);
    if (!match) {
      rest.push({ label: key, value: `${value}` });
      continue;
    }
    const eye = match[1] as EyeLaterality;
    byEye.set(eye, [
      ...(byEye.get(eye) ?? []),
      // "Visual acuity corrected 2025 — visual acuity corrected 20/20".
      record.title.toLowerCase().includes(match[2].toLowerCase())
        ? `${value}`
        : `${match[2]} ${value}`,
    ]);
  }
  return [
    ...[...byEye].map(([eye, values]) => ({
      label: EYE_LABELS[eye],
      value: values.join(' · '),
    })),
    ...rest,
  ];
}

export function EyeMetricsPanel({ records }: { records: OptometryRecord[] }) {
  const { t } = useInterfaceLanguage();
  const metrics = records.filter((record) => metricKinds.has(record.kind));

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <h2 className="text-base font-semibold text-gray-900">
        {t('Exam measurements')}
      </h2>
      {metrics.length > 0 ? (
        <ul className="mt-2 divide-y divide-gray-100">
          {metrics.map((record) => {
            const lines = metricLines(record);
            const kind = t(OPTOMETRY_KIND_LABELS[record.kind]);
            // "Visual acuity" over a record itself called "Visual acuity".
            const named = record.title
              .toLowerCase()
              .includes(OPTOMETRY_KIND_LABELS[record.kind].toLowerCase());
            // The readings say which eye they are for; the record's own guess
            // names one eye even when it holds both.
            const eye =
              !lines.some((line) =>
                Object.values(EYE_LABELS).includes(line.label),
              ) &&
              record.laterality &&
              t(EYE_LABELS[record.laterality]);
            return (
              <li key={record.id} className="py-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="min-w-0 break-words text-sm font-semibold text-gray-900">
                    <bdi>{record.title}</bdi>
                  </h3>
                  <span className="shrink-0 text-xs text-gray-600">
                    {formatRecordDate(record.date, '')}
                  </span>
                </div>
                {(!named || eye) && (
                  <p className="text-xs text-gray-600">
                    {[!named && kind, eye].filter(Boolean).join(' · ')}
                  </p>
                )}
                {lines.length > 0 ? (
                  <dl className="mt-1 text-sm">
                    {lines.map((line) => (
                      <div key={line.label} className="flex flex-wrap gap-x-2">
                        <dt className="text-gray-600">{t(line.label)}</dt>
                        <dd className="font-medium text-gray-900">
                          <bdi>{line.value}</bdi>
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  record.summary && (
                    <p className="mt-1 text-sm text-gray-700">
                      <bdi>{record.summary}</bdi>
                    </p>
                  )
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-gray-600">
          {t(
            'No eye measurements yet. They appear here once synced, imported or added.',
          )}
        </p>
      )}
    </section>
  );
}
