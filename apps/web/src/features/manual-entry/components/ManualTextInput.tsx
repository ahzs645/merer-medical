export function ManualTextInput({
  label,
  value,
  placeholder,
  onChange,
  id: givenId,
  inputMode,
  type = 'text',
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  /** Labels are translated, so give one where the id must stay put. */
  id?: string;
  inputMode?: 'numeric' | 'decimal';
  type?: 'text' | 'tel';
}) {
  const id =
    givenId ??
    `manual-record-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-gray-900">
        {label}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 block w-full rounded-md border border-gray-300 px-3 py-2 text-base text-gray-900 shadow-sm focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600"
      />
    </div>
  );
}

export const SpecialtyTextInput = ManualTextInput;
