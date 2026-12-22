import { TreatmentPlanItem } from '../types';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { useToothNumbering } from '../hooks/useToothNumbering';
import { formatTeeth } from '../utils/dentalReferenceData';
import { RecordTitleLink } from './RecordTitleLink';

export function TreatmentPlanPanel({ items }: { items: TreatmentPlanItem[] }) {
  const { t } = useInterfaceLanguage();
  const [numbering] = useToothNumbering();

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <h2 className="text-base font-semibold text-gray-900">
        {t('Treatment plan')}
      </h2>
      {items.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {items.map((item) => {
            // Codes and signatures are on the record's own page.
            const costs = [
              item.record.details?.estimatedCost &&
                `${t('Estimate')}: ${item.record.details.estimatedCost}`,
              item.record.details?.patientPortion &&
                `${t('Patient portion')}: ${item.record.details.patientPortion}`,
            ].filter(Boolean);
            return (
              <article key={item.id} className="rounded-md bg-gray-50 p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-sm font-semibold text-gray-900">
                    <RecordTitleLink record={item.record} />
                  </h3>
                  <p className="shrink-0 text-xs capitalize text-gray-600">
                    {item.priority === 'high' && (
                      <span className="font-semibold text-red-700">
                        {t(item.priority)}
                        {' · '}
                      </span>
                    )}
                    {t(item.status)}
                  </p>
                </div>
                {item.toothNumbers.length > 0 && (
                  <p className="mt-1 text-sm text-gray-600">
                    {t('Teeth')}: {formatTeeth(item.toothNumbers, numbering)}
                  </p>
                )}
                {costs.length > 0 && (
                  <p className="mt-1 text-xs text-gray-600">
                    {costs.join(' · ')}
                  </p>
                )}
                {item.record.summary && (
                  <p className="mt-1 line-clamp-2 text-sm text-gray-700">
                    <bdi>{item.record.summary}</bdi>
                  </p>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-gray-600">
          {t('Planned dental procedures and referrals will appear here.')}
        </p>
      )}
    </section>
  );
}
