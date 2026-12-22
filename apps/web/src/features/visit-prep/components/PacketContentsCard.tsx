import { PacketOptions } from '../types';
import { Disclosure } from '../../../shared/components/Disclosure';
import { CheckboxChip } from './CheckboxChip';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';

/** Every selectable section of the printable summary. */
const SECTIONS: { key: keyof PacketOptions; label: string }[] = [
  { key: 'includeProblems', label: 'Problems' },
  { key: 'includeMedications', label: 'Medications' },
  { key: 'includeAllergies', label: 'Allergies' },
  { key: 'includeLabs', label: 'Abnormal labs' },
  { key: 'includeDocuments', label: 'Documents' },
  { key: 'includeImaging', label: 'Imaging' },
  { key: 'includeProcedures', label: 'Procedures' },
  { key: 'includeQuestions', label: 'Visit questions' },
];

export function PacketContentsCard({
  packetOptions,
  updatePacketOption,
}: {
  packetOptions: PacketOptions;
  updatePacketOption: (option: keyof PacketOptions, checked: boolean) => void;
}) {
  const { t } = useInterfaceLanguage();
  const selected = SECTIONS.filter(
    (section) => packetOptions[section.key],
  ).length;
  const allSelected = selected === SECTIONS.length;

  const leftOut = SECTIONS.filter((section) => !packetOptions[section.key]);

  return (
    <Disclosure
      title={t('Included records')}
      note={
        <>
          <span>
            {t('{selected} of {total} included')
              .replace('{selected}', String(selected))
              .replace('{total}', String(SECTIONS.length))}
          </span>
          {/* What a provider will not see is said without opening anything. */}
          {leftOut.length > 0 && selected > 0 ? (
            <span className="block">
              {t('Left out: {list}').replace(
                '{list}',
                leftOut.map((section) => t(section.label)).join(', '),
              )}
            </span>
          ) : null}
        </>
      }
      className="rounded-md bg-white px-4 py-2 shadow-sm ring-1 ring-gray-200"
    >
      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((section) => (
          <CheckboxChip
            key={section.key}
            checked={packetOptions[section.key]}
            label={section.label}
            onChange={(checked) => updatePacketOption(section.key, checked)}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          for (const section of SECTIONS) {
            updatePacketOption(section.key, !allSelected);
          }
        }}
        className="mt-1 inline-flex min-h-9 items-center rounded-md text-sm font-medium text-primary-700 hover:text-primary-800"
      >
        {allSelected ? 'Clear all' : 'Select all'}
      </button>
    </Disclosure>
  );
}
