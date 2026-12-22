import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDownIcon, PlusIcon } from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';

import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { useUser } from '../../app/providers/UserProvider';
import { Routes as AppRoutes } from '../../Routes';
import { buildAddRecordPath } from '../manual-entry/addRecordPath';
import { AppPage } from '../../shared/components/AppPage';
import { Disclosure } from '../../shared/components/Disclosure';
import { GenericBanner } from '../../shared/components/GenericBanner';
import { normalizeGender } from '../../shared/utils/administrativeGender';
import { MaintenanceRule, Reminder, ReminderStatus } from './rules';
import {
  dismissedStorageKey,
  readDismissed,
  useReminders,
} from './useReminders';

function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

const NEEDS_ACTION: ReminderStatus[] = ['overdue', 'due'];

// Where the "Log record" action sends the user for a given rule: matching
// vaccines, labs, or procedures so completing a reminder takes one tap.
function addRecordTarget(rule: MaintenanceRule): string {
  if (rule.logAs) {
    return buildAddRecordPath({
      ...rule.logAs,
      returnTo: AppRoutes.HealthMaintenance,
    });
  }
  const type =
    rule.category === 'Immunization' || rule.vaccineKeys?.length
      ? 'immunization'
      : rule.labLoinc?.length
        ? 'lab'
        : 'procedure';
  return buildAddRecordPath({
    type,
    title: rule.title,
    returnTo: AppRoutes.HealthMaintenance,
  });
}

const STATUS_META: Record<'overdue' | 'due', { label: string; dot: string }> = {
  overdue: { label: 'Overdue', dot: 'bg-red-500' },
  due: { label: 'Due / recommended', dot: 'bg-amber-500' },
};

export function HealthMaintenanceTab() {
  const { t } = useInterfaceLanguage();
  const user = useUser();
  const { reminders, status } = useReminders();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const missingProfileFields = [
    user.birthday ? undefined : 'birth date',
    normalizeGender(user.gender) ? undefined : 'sex/gender',
  ].filter((field): field is string => Boolean(field));
  const hasLimitedProfile = missingProfileFields.length > 0;

  useEffect(() => {
    setDismissed(readDismissed(user.id));
  }, [user.id]);

  const persistDismissed = useCallback(
    (next: string[]) => {
      setDismissed(next);
      try {
        localStorage.setItem(
          dismissedStorageKey(user.id),
          JSON.stringify(next),
        );
      } catch {
        // ignore storage failures (e.g. private mode)
      }
    },
    [user.id],
  );

  const dismissReminder = useCallback(
    (ruleId: string) => {
      persistDismissed([...new Set([...dismissed, ruleId])]);
    },
    [dismissed, persistDismissed],
  );

  const visibleReminders = useMemo(
    () => reminders.filter((reminder) => !dismissed.includes(reminder.rule.id)),
    [reminders, dismissed],
  );

  const grouped = useMemo(() => {
    const map = new Map<ReminderStatus, Reminder[]>();
    visibleReminders.forEach((reminder) => {
      const list = map.get(reminder.status) ?? [];
      list.push(reminder);
      map.set(reminder.status, list);
    });
    return map;
  }, [visibleReminders]);

  const dismissedCount = reminders.length - visibleReminders.length;

  const actionCount =
    (grouped.get('overdue')?.length ?? 0) + (grouped.get('due')?.length ?? 0);
  const settled = [
    ...(grouped.get('up-to-date') ?? []),
    ...(grouped.get('complete') ?? []),
  ];

  return (
    <AppPage banner={<GenericBanner text="Health maintenance" />}>
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="page-column grid w-full grid-cols-1 gap-3 px-4 py-4 pb-24 sm:px-6 lg:px-8">
          {status === 'loading' ? (
            <Placeholder text="Checking your preventive care…" />
          ) : (
            <>
              {hasLimitedProfile ? (
                <p className="rounded-md bg-white px-4 py-3 text-sm text-gray-700 shadow-sm ring-1 ring-gray-200">
                  Add {joinLabels(missingProfileFields)} in{' '}
                  <Link
                    to={AppRoutes.Settings}
                    className="text-primary-700 hover:text-primary-900 font-semibold"
                  >
                    Settings
                  </Link>{' '}
                  to see every reminder. Some are left out without it.
                </p>
              ) : (
                actionCount === 0 && (
                  <p className="rounded-md bg-white px-4 py-3 text-sm text-gray-700 shadow-sm ring-1 ring-gray-200">
                    {t('You appear up to date on tracked preventive care.')}
                  </p>
                )
              )}

              {hasLimitedProfile && reminders.length === 0 && (
                <Placeholder text="Add a birth date in Settings to evaluate preventive-care reminders." />
              )}

              {(['overdue', 'due'] as const).map((key) => {
                const items = grouped.get(key);
                if (!items || items.length === 0) return null;
                const meta = STATUS_META[key];
                return (
                  <section key={key}>
                    <div className="mb-1.5 flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${meta.dot}`}
                      />
                      <h2 className="text-sm font-semibold text-gray-900">
                        {t(meta.label)} ({items.length})
                      </h2>
                    </div>
                    <ReminderList items={items} onDismiss={dismissReminder} />
                  </section>
                );
              })}

              {settled.length > 0 && (
                <Disclosure
                  title={`${t('Up to date')} (${settled.length})`}
                  className="rounded-md bg-white px-4 py-1 shadow-sm ring-1 ring-gray-200"
                >
                  <ReminderList items={settled} onDismiss={dismissReminder} />
                </Disclosure>
              )}

              {dismissedCount > 0 && (
                <div className="flex items-center justify-between rounded-md bg-white px-4 py-1 text-xs text-gray-500 shadow-sm ring-1 ring-gray-200">
                  <span>
                    {t(
                      dismissedCount === 1
                        ? '{count} item dismissed'
                        : '{count} items dismissed',
                    ).replace('{count}', `${dismissedCount}`)}
                  </span>
                  <button
                    type="button"
                    onClick={() => persistDismissed([])}
                    className="text-primary-700 hover:text-primary-900 -me-2 inline-flex min-h-9 items-center px-2 font-semibold"
                  >
                    {t('Show them again')}
                  </button>
                </div>
              )}

              <p className="text-xs text-gray-600">
                {t(
                  'Based on your records here and general guidance. Your clinician’s advice comes first.',
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </AppPage>
  );
}

function ReminderList({
  items,
  onDismiss,
}: {
  items: Reminder[];
  onDismiss: (ruleId: string) => void;
}) {
  return (
    <ul className="divide-y divide-gray-100 rounded-md bg-white shadow-sm ring-1 ring-gray-200">
      {items.map((reminder) => (
        <li key={reminder.rule.id}>
          <ReminderRow reminder={reminder} onDismiss={onDismiss} />
        </li>
      ))}
    </ul>
  );
}

/** What it is and where it stands; why, and what to do, once it is opened. */
function ReminderRow({
  reminder,
  onDismiss,
}: {
  reminder: Reminder;
  onDismiss: (ruleId: string) => void;
}) {
  const { t } = useInterfaceLanguage();
  const { rule } = reminder;
  return (
    <details className="group/reminder">
      <summary className="focus-visible:outline-primary flex cursor-pointer list-none items-center gap-3 rounded-md px-4 py-3 focus-visible:outline focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-gray-900">{rule.title}</h3>
          <span className="block text-sm text-gray-600">
            {reminder.summary}
          </span>
        </span>
        <ChevronDownIcon
          className="h-5 w-5 shrink-0 text-gray-400 group-open/reminder:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="px-4 pb-3">
        <p className="text-sm text-gray-600">{rule.info}</p>
        {NEEDS_ACTION.includes(reminder.status) && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <Link
              to={addRecordTarget(rule)}
              aria-label={`${t('Add the record')}: ${rule.title}`}
              className="bg-primary hover:bg-primary-700 inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-white shadow-sm"
            >
              <PlusIcon className="h-4 w-4" />
              {t('Add the record')}
            </Link>
            <button
              type="button"
              onClick={() => onDismiss(rule.id)}
              aria-label={`${t('Hide this')}: ${rule.title}`}
              className="inline-flex min-h-9 items-center rounded-md px-3 text-sm font-semibold text-gray-600 hover:bg-gray-100"
            >
              {t('Hide this')}
            </button>
          </div>
        )}
      </div>
    </details>
  );
}

function Placeholder({ text }: { text: string }) {
  return (
    <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
      {text}
    </div>
  );
}
