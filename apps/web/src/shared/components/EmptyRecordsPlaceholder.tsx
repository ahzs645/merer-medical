import {
  ArrowUpTrayIcon,
  LinkIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';
import { Routes } from '../../Routes';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';

/** The same three ways in that Sources offers, so an empty page has no dead end. */
const WAYS_TO_START = [
  {
    to: `${Routes.AddConnection}?task=portal`,
    label: 'Connect a patient portal',
    icon: LinkIcon,
  },
  {
    to: `${Routes.AddConnection}?task=import`,
    label: 'Import a file',
    icon: ArrowUpTrayIcon,
  },
  {
    to: Routes.AddRecord,
    label: 'Add a record by hand',
    icon: PencilSquareIcon,
  },
];

export function EmptyRecordsPlaceholder({
  addRecordTo = Routes.AddRecord,
}: {
  /** The add form for the page it is on, e.g. a lab result from Labs. */
  addRecordTo?: string;
}) {
  const { t } = useInterfaceLanguage();

  return (
    <div className="flex h-full w-full flex-col justify-center overflow-y-auto bg-gray-50 px-4 py-8 sm:p-10">
      <div className="mx-auto w-full max-w-md">
        {/* h2: this sits inside a page that already has its banner <h1>. */}
        <h2 className="text-2xl font-bold text-gray-900">
          {t('No records yet')}
        </h2>
        <p className="mt-1 text-base text-gray-700">
          {t('Choose how to start. You can use the others later.')}
        </p>
        <ul className="mt-6 space-y-3">
          {WAYS_TO_START.map(({ to, label, icon: Icon }) => (
            <li key={label}>
              <Link
                to={to === Routes.AddRecord ? addRecordTo : to}
                className="flex min-h-14 items-center gap-3 rounded-md bg-white px-4 text-base font-semibold text-gray-900 shadow-sm ring-1 ring-gray-200 hover:bg-primary-50"
              >
                <Icon
                  className="text-primary-700 h-6 w-6 shrink-0"
                  aria-hidden="true"
                />
                {t(label)}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
