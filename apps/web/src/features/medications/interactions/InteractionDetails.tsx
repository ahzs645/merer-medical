import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { Badge, type BadgeTone } from '../../../shared/components/Badge';
import { safeFormatDate } from '../../../shared/utils/dateFormatters';
import type { useMedicationInteractions } from '../hooks/useMedicationInteractions';
import { humanize } from '../medicationViewModel';

const SEVERITY_TONES: Record<string, BadgeTone> = {
  contraindicated: 'danger',
  major: 'danger',
  moderate: 'warning',
};

/** What the interaction check found, for the sheet it opens in. */
export function InteractionDetails({
  interactions,
  unchecked,
  updatedAt,
}: Pick<
  ReturnType<typeof useMedicationInteractions>,
  'interactions' | 'unchecked'
> & { updatedAt?: string }) {
  const { t } = useInterfaceLanguage();

  return (
    <div className="space-y-4 px-4 py-4 sm:px-6">
      {interactions.length === 0 ? (
        <p className="text-sm text-gray-800">
          {t(
            'No known interactions between the medications that could be checked. That does not prove the combination is safe.',
          )}
        </p>
      ) : (
        <>
          <p className="text-sm font-medium text-gray-900">
            {t(
              'Ask a pharmacist or clinician about these. Do not stop or change a medication on your own.',
            )}
          </p>
          <ul className="grid gap-3">
            {interactions.map((interaction) => (
              <li
                key={`${interaction.id}|${interaction.medications?.join('|')}`}
                className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-gray-800"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 font-semibold text-gray-900">
                    {(interaction.medications ?? interaction.drugs).join(' + ')}
                  </h3>
                  <Badge
                    tone={SEVERITY_TONES[interaction.severity] ?? 'neutral'}
                  >
                    {humanize(interaction.severity)}
                  </Badge>
                </div>
                <p className="mt-1">
                  {t('Listed as')} {interaction.drugs.join(' + ')}
                </p>
                {interaction.description && (
                  <p className="mt-2">{interaction.description}</p>
                )}
                {interaction.management && (
                  <p className="mt-1">{interaction.management}</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {unchecked.length > 0 && (
        <p className="text-sm text-gray-800">
          <span className="font-semibold">
            {t('Not checked, because the list does not know them:')}
          </span>{' '}
          {unchecked.join(', ')}
        </p>
      )}
      <p className="border-t border-gray-200 pt-3 text-xs text-gray-600">
        {t(
          'Stopped medications are not part of this check. Ask a pharmacist or clinician before changing anything.',
        )}{' '}
        {t('Source')}: DDInter
        {updatedAt ? `, ${safeFormatDate(updatedAt, 'PP', updatedAt)}` : ''}
      </p>
    </div>
  );
}
