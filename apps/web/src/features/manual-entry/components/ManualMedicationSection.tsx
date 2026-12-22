import type { ManualRecordFormController } from '../hooks/useManualRecordForm';
import type { ManualMedicationUse } from '../manualFhirDocument';
import { AllergyEntryNotice } from '../../medications/allergyCheck/AllergyEntryNotice';
import { ChoiceField } from './ChoiceField';
import { ManualTextInput } from './ManualTextInput';

const useOptions: Array<{ value: ManualMedicationUse; label: string }> = [
  { value: 'taking', label: 'Taking now' },
  { value: 'stopped', label: 'Stopped' },
  { value: 'planned', label: 'Planned' },
];

/**
 * Whether it is being taken comes first: without it every typed medication
 * was filed as "status unknown", so one taken every day was listed under
 * Planned.
 */
export function ManualMedicationSection({
  form,
}: {
  form: ManualRecordFormController;
}) {
  const {
    t,
    title,
    dose,
    setDose,
    frequency,
    setFrequency,
    route,
    setRoute,
    medicationUse,
    setMedicationUse,
  } = form;

  return (
    <>
      {medicationUse !== 'stopped' && (
        <AllergyEntryNotice adding="medication" name={title} />
      )}
      <ChoiceField
        legend={t('Are you taking it?')}
        name="manual-record-medication-use"
        value={medicationUse}
        onChange={setMedicationUse}
        options={useOptions.map((option) => ({
          value: option.value,
          label: t(option.label),
        }))}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <ManualTextInput
          label={t('Dose')}
          id="manual-record-dose"
          value={dose}
          placeholder={t('e.g. 10 mg')}
          onChange={setDose}
        />
        <ManualTextInput
          label={t('Frequency')}
          id="manual-record-frequency"
          value={frequency}
          placeholder={t('e.g. twice daily')}
          onChange={setFrequency}
        />
        <ManualTextInput
          label={t('Route')}
          id="manual-record-route"
          value={route}
          placeholder={t('e.g. oral')}
          onChange={setRoute}
        />
      </div>
    </>
  );
}
