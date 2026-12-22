import type { ManualRecordFormController } from '../hooks/useManualRecordForm';
import type { ManualAllergySeverity } from '../manualFhirDocument';
import { AllergyEntryNotice } from '../../medications/allergyCheck/AllergyEntryNotice';
import { ChoiceField } from './ChoiceField';
import { ManualTextInput } from './ManualTextInput';

const severityOptions: Array<{
  value: ManualAllergySeverity | 'not-sure';
  label: string;
}> = [
  { value: 'mild', label: 'Mild' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'severe', label: 'Severe' },
  { value: 'not-sure', label: 'Not sure' },
];

/** What happened, and how bad it was: the two things a stranger needs. */
export function ManualAllergySection({
  form,
}: {
  form: ManualRecordFormController;
}) {
  const {
    t,
    title,
    allergyReaction,
    setAllergyReaction,
    allergySeverity,
    setAllergySeverity,
  } = form;

  return (
    <>
      <AllergyEntryNotice adding="allergy" name={title} />
      <ManualTextInput
        label={t('What happened?')}
        id="manual-record-reaction"
        value={allergyReaction}
        placeholder={t('e.g. hives, swelling, trouble breathing')}
        onChange={setAllergyReaction}
      />
      <ChoiceField
        legend={t('How bad was it?')}
        name="manual-record-allergy-severity"
        value={allergySeverity || 'not-sure'}
        onChange={(value) =>
          setAllergySeverity(value === 'not-sure' ? '' : value)
        }
        options={severityOptions.map((option) => ({
          value: option.value,
          label: t(option.label),
        }))}
      />
    </>
  );
}
