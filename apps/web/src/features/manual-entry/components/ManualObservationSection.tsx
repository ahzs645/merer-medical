import { StylizedSelect } from '../../../shared/components/StylizedSelect';
import {
  type ManualObservationAbsentReason,
  type ManualObservationValueKind,
} from '../clinicalTerminology';
import type { ManualRecordFormController } from '../hooks/useManualRecordForm';
import { isBloodPressureName } from '../knownVitals';
import { ManualLabRowsSection } from './ManualLabRowsSection';
import { ManualTextInput } from './ManualTextInput';
import { MoreDetails } from './MoreDetails';

const inputClass =
  'mt-2 block w-full rounded-md border border-gray-300 px-3 py-2 text-base text-gray-900 shadow-sm focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600';

const labelClass = 'block text-sm font-semibold text-gray-900';

export function ManualObservationSection({
  form,
}: {
  form: ManualRecordFormController;
}) {
  const {
    t,
    isObservationType,
    isSocialHistoryType,
    isDeviceImportType,
    specialty,
    recordType,
    isEditing,
    valueKind,
    setValueKind,
    comparator,
    setComparator,
    absentReason,
    setAbsentReason,
    value,
    setValue,
    rangeLow,
    setRangeLow,
    rangeHigh,
    setRangeHigh,
    rangeText,
    setRangeText,
    interpretation,
    setInterpretation,
  } = form;

  // A tooth finding is saved as an observation, but it has no value, unit or
  // reference range; those fields made a cavity look like a lab result.
  if (isDeviceImportType || specialty === 'dental') return null;

  // "Smoking: 10 a day, stopped in 2019" is an answer, not a measurement. It
  // was asked for with a comparator, a unit and a reference range.
  if (isSocialHistoryType) {
    return (
      <ManualTextInput
        id="manual-record-value"
        label={t('Details')}
        value={value}
        placeholder={t('e.g. never, or 10 a day until 2019')}
        onChange={setValue}
      />
    );
  }

  if (!isObservationType) return null;
  if (recordType === 'lab' && !isEditing) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ManualLabRowsSection form={form} />
      </div>
    );
  }

  return (
    <>
      <ReadingFields form={form} />
      <MoreDetails
        label={t('More details')}
        defaultOpen={Boolean(
          comparator ||
            rangeLow ||
            rangeHigh ||
            rangeText ||
            interpretation ||
            valueKind === 'string' ||
            valueKind === 'coded',
        )}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="manual-record-value-kind" className={labelClass}>
              {t('Value type')}
            </label>
            <StylizedSelect
              id="manual-record-value-kind"
              value={valueKind}
              onChange={(value) =>
                setValueKind(value as ManualObservationValueKind)
              }
              className="mt-2"
              buttonClassName="text-base"
              options={[
                { value: 'quantity', label: t('Number') },
                { value: 'string', label: t('Text') },
                { value: 'coded', label: t('Coded') },
                { value: 'absent', label: t('Not measured') },
              ]}
            />
          </div>
          {valueKind === 'absent' ? (
            <div>
              <label
                htmlFor="manual-record-absent-reason"
                className={labelClass}
              >
                {t('Reason')}
              </label>
              <StylizedSelect
                id="manual-record-absent-reason"
                value={absentReason}
                onChange={(value) =>
                  setAbsentReason(value as ManualObservationAbsentReason)
                }
                className="mt-2"
                buttonClassName="text-base"
                options={[
                  { value: 'pending', label: t('Pending') },
                  { value: 'not-performed', label: t('Not performed') },
                  { value: 'unknown', label: t('Unknown') },
                  { value: 'not-applicable', label: t('N/A') },
                ]}
              />
            </div>
          ) : (
            <div>
              <label htmlFor="manual-record-comparator" className={labelClass}>
                {t('Comparator')}
              </label>
              <StylizedSelect
                id="manual-record-comparator"
                value={comparator}
                disabled={valueKind !== 'quantity'}
                onChange={setComparator}
                className="mt-2"
                buttonClassName="text-base"
                options={[
                  { value: '', label: '=' },
                  { value: '<', label: '<' },
                  { value: '<=', label: '<=' },
                  { value: '>', label: '>' },
                  { value: '>=', label: '>=' },
                ]}
              />
            </div>
          )}
          <ManualTextInput
            id="manual-record-range-low"
            label={t('Range low')}
            value={rangeLow}
            inputMode="decimal"
            onChange={setRangeLow}
          />
          <ManualTextInput
            id="manual-record-range-high"
            label={t('Range high')}
            value={rangeHigh}
            inputMode="decimal"
            onChange={setRangeHigh}
          />
          <ManualTextInput
            id="manual-record-range-text"
            label={t('Range text')}
            value={rangeText}
            placeholder={t('e.g. Negative')}
            onChange={setRangeText}
          />
          <ManualTextInput
            id="manual-record-interpretation"
            label={t('Interpretation')}
            value={interpretation}
            onChange={setInterpretation}
          />
        </div>
      </MoreDetails>
    </>
  );
}

/** The reading itself: two boxes for a blood pressure, one for the rest. */
function ReadingFields({ form }: { form: ManualRecordFormController }) {
  const {
    t,
    title,
    valueKind,
    setValueKind,
    setAbsentReason,
    value,
    setValue,
    unit,
    setUnit,
    submitAttempted,
    valueProblem,
  } = form;
  const notMeasured = valueKind === 'absent';
  const invalid = submitAttempted && Boolean(valueProblem);
  const fieldClass = invalid
    ? inputClass
        .replace('border-gray-300', 'border-red-400')
        .replace('focus:border-primary-600', 'focus:border-red-500')
        .replace('focus:ring-primary-600', 'focus:ring-red-500')
    : inputClass;
  const describedBy = invalid ? 'manual-record-value-error' : undefined;

  const isPressure = valueKind === 'quantity' && isBloodPressureName(title);
  const [systolic = '', diastolic = ''] = value.split('/');
  const setPressure = (top: string, bottom: string) =>
    setValue(top || bottom ? `${top.trim()}/${bottom.trim()}` : '');

  return (
    <div>
      {!notMeasured && (
        <div className="grid grid-cols-2 gap-4">
          {isPressure ? (
            <>
              <div>
                <label htmlFor="manual-record-value" className={labelClass}>
                  {t('Systolic (top)')}
                </label>
                <input
                  id="manual-record-value"
                  type="text"
                  inputMode="numeric"
                  value={systolic}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(event) =>
                    setPressure(event.target.value, diastolic)
                  }
                  className={fieldClass}
                />
              </div>
              <div>
                <label
                  htmlFor="manual-record-value-diastolic"
                  className={labelClass}
                >
                  {t('Diastolic (bottom)')}
                </label>
                <input
                  id="manual-record-value-diastolic"
                  type="text"
                  inputMode="numeric"
                  value={diastolic}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(event) =>
                    setPressure(systolic, event.target.value)
                  }
                  className={fieldClass}
                />
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="manual-record-value" className={labelClass}>
                {t('Value')}
              </label>
              <input
                id="manual-record-value"
                type="text"
                inputMode={valueKind === 'quantity' ? 'decimal' : undefined}
                value={value}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(event) => setValue(event.target.value)}
                className={fieldClass}
              />
            </div>
          )}
          <div className={isPressure ? 'col-span-2' : ''}>
            <label htmlFor="manual-record-unit" className={labelClass}>
              {t('Unit')}
            </label>
            <input
              id="manual-record-unit"
              type="text"
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      )}
      {invalid && valueProblem && (
        <p
          id="manual-record-value-error"
          role="alert"
          className="mt-1 text-xs font-medium text-red-600"
        >
          {t(valueProblem)}
        </p>
      )}
      <label className="mt-2 flex min-h-9 w-fit items-center gap-2 text-sm font-medium text-gray-700">
        <input
          type="checkbox"
          checked={notMeasured}
          onChange={(event) => {
            setValueKind(event.target.checked ? 'absent' : 'quantity');
            if (event.target.checked) setAbsentReason('not-performed');
          }}
          className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-600"
        />
        {t('Not measured')}
      </label>
    </div>
  );
}
