import {
  BeakerIcon,
  CalendarDaysIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  CpuChipIcon,
  DocumentTextIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  EyeIcon,
  FaceSmileIcon,
  FlagIcon,
  HeartIcon,
  HomeIcon,
  PaperAirplaneIcon,
  ScissorsIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  UsersIcon,
} from '@heroicons/react/24/outline';

import type { ManualRecordFormController } from '../hooks/useManualRecordForm';

type PickerCard = {
  label: string;
  icon: typeof BeakerIcon;
  apply: (form: ManualRecordFormController) => void;
};

type PickerGroup = {
  title: string;
  cards: PickerCard[];
};

// Cards map the friendly entry point a user picks to the underlying record
// state. Selecting one scopes the form so its structured fields are shown.
const pickerGroups: PickerGroup[] = [
  {
    title: 'Results & measurements',
    cards: [
      {
        label: 'Lab / result',
        icon: BeakerIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('lab');
        },
      },
      {
        label: 'Vital sign',
        icon: HeartIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('vital');
        },
      },
    ],
  },
  {
    title: 'Medications & clinical history',
    cards: [
      {
        label: 'Medication',
        icon: ClipboardDocumentListIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('medicationstatement');
        },
      },
      {
        label: 'Condition / diagnosis',
        icon: ExclamationCircleIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('condition');
        },
      },
      {
        label: 'Allergy',
        icon: ExclamationTriangleIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('allergyintolerance');
        },
      },
      {
        label: 'Family history',
        icon: UsersIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('familymemberhistory');
        },
      },
      {
        label: 'Social history',
        icon: HomeIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('socialhistory');
        },
      },
      {
        label: 'Immunization',
        icon: ShieldCheckIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('immunization');
        },
      },
      {
        label: 'Procedure',
        icon: ScissorsIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('procedure');
        },
      },
      {
        label: 'Encounter / visit',
        icon: CalendarDaysIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('encounter');
        },
      },
      {
        label: 'Referral',
        icon: PaperAirplaneIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('servicerequest');
        },
      },
      {
        label: 'Care plan',
        icon: ClipboardDocumentCheckIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('careplan');
        },
      },
      {
        label: 'Health goal',
        icon: FlagIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('goal');
        },
      },
      {
        label: 'Insurance / coverage',
        icon: ShieldCheckIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('coverage');
        },
      },
    ],
  },
  {
    title: 'Specialty',
    cards: [
      {
        label: 'Dental',
        icon: FaceSmileIcon,
        apply: (form) => form.updateSpecialty('dental'),
      },
      {
        label: 'Eye care / optometry',
        icon: EyeIcon,
        apply: (form) => form.updateSpecialty('optometry'),
      },
      {
        label: 'Vision prescription',
        icon: Squares2X2Icon,
        // Goes through the optometry entry kind rather than setting the record
        // type directly: the lens fields only render under the optometry
        // specialty, so a bare `visionprescription` is a prescription form with
        // nowhere to type the prescription.
        apply: (form) => form.applyOptometryEntryKind('glassesPrescription'),
      },
    ],
  },
  {
    title: 'Files & devices',
    cards: [
      {
        label: 'Document / file',
        icon: DocumentTextIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('document');
        },
      },
      {
        label: 'Device import',
        icon: CpuChipIcon,
        apply: (form) => {
          form.updateSpecialty('general');
          form.setRecordType('device');
        },
      },
    ],
  },
];

export function ManualRecordTypePicker({
  form,
  onPick,
}: {
  form: ManualRecordFormController;
  onPick: () => void;
}) {
  const { t } = form;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-gray-600">
        {t('What kind of record do you want to add?')}
      </p>
      {pickerGroups.map((group) => (
        <div key={group.title}>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {t(group.title)}
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {group.cards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => {
                    card.apply(form);
                    onPick();
                  }}
                  className="hover:border-primary-400 hover:bg-primary-50 focus:ring-primary-200 flex min-h-11 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-start shadow-sm transition-colors focus:outline-none focus:ring-2"
                >
                  <Icon
                    className="text-primary-700 h-5 w-5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words text-sm font-semibold text-gray-900">
                    {t(card.label)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
