import { Disclosure } from '../../../shared/components/Disclosure';
import {
  BeakerIcon,
  CameraIcon,
  ClipboardDocumentListIcon,
  EyeIcon,
  PlusIcon,
  ScissorsIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';

import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { Routes as AppRoutes } from '../../../Routes';
import { OptometryEntryKind } from '../../manual-entry/manualRecordTypes';

type QuickAddItem = {
  kind: OptometryEntryKind;
  label: string;
  icon: typeof PlusIcon;
};

// The manual-entry form reads `?specialty=optometry&optometry=<kind>` and
// pre-selects the matching eye-care record type on load.
const QUICK_ADD_ITEMS: QuickAddItem[] = [
  {
    kind: 'glassesPrescription',
    label: 'Glasses Rx',
    icon: EyeIcon,
  },
  {
    kind: 'contactLensPrescription',
    label: 'Contacts Rx',
    icon: SparklesIcon,
  },
  { kind: 'checkup', label: 'Eye exam', icon: ClipboardDocumentListIcon },
  { kind: 'surgery', label: 'Surgery', icon: ScissorsIcon },
  { kind: 'refraction', label: 'Refraction', icon: BeakerIcon },
  { kind: 'visualAcuity', label: 'Visual acuity', icon: EyeIcon },
  { kind: 'iop', label: 'Eye pressure', icon: BeakerIcon },
  { kind: 'imaging', label: 'Eye image', icon: CameraIcon },
];

function addRecordLink(kind: OptometryEntryKind) {
  return `${AppRoutes.AddRecord}?specialty=optometry&optometry=${kind}`;
}

export function OptometryQuickAdd() {
  const { t } = useInterfaceLanguage();

  return (
    <Disclosure
      className="rounded-md bg-white px-4 py-1 shadow-sm ring-1 ring-gray-200"
      title={t('Add an eye-care record')}
    >
      <div className="flex flex-wrap gap-2 pb-2">
        {QUICK_ADD_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.kind}
              to={addRecordLink(item.kind)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-white px-3 text-sm font-semibold text-gray-700 shadow-sm ring-1 ring-gray-300 hover:bg-gray-50"
            >
              <Icon className="h-4 w-4" />
              {t(item.label)}
            </Link>
          );
        })}
      </div>
    </Disclosure>
  );
}
