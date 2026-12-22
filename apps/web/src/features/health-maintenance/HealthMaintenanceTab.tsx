import { useCallback, useEffect, useMemo, useState } from 'react';
import { PlusIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';

import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { useUser } from '../../app/providers/UserProvider';
import { Routes as AppRoutes } from '../../Routes';
import { buildAddRecordPath } from '../manual-entry/addRecordPath';
import { AppPage } from '../../shared/components/AppPage';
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

const STATUS_ORDER: ReminderStatus[] = [
  'overdue',
  'due',
  'up-to-date',
  'complete',
];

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

const STATUS_META: Record<
  ReminderStatus,
  { label: string; badge: string; dot: string }
> = {
  overdue: {
    label: 'Overdue',
    badge: 'bg-red-50 text-red-700 ring-red-600/20',
    dot: 'bg-red-500',
  },
  due: {
    label: 'Due / recommended',
    badge: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    dot: 'bg-amber-500',
  },
  'up-to-date': {
    label: 'Up to date',
    badge: 'bg-green-50 text-green-700 ring-green-600/20',
    dot: 'bg-green-500',
  },
  complete: {
    label: 'Complete',
    badge: 'bg-green-50 text-green-700 ring-green-600/20',
    dot: 'bg-green-500',
  },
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

  return (
    <AppPage banner={<GenericBanner text="Health maintenance" />}>
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="page-column grid w-full grid-cols-1 gap-3 px-4 py-4 pb-24 sm:px-6 lg:px-8">
          {status === 'loading' ? (
            <Placeholder text="Checking your preventive care…" />
          ) : (
            <>
              <div className="rounded-md bg-white px-4 py-3 text-sm text-gray-700 shadow-sm ring-1 ring-gray-200">
                {hasLimitedProfile ? (
                  <span>
                    Add {joinLabels(missingProfileFields)} in{' '}
                    <Link
                      to={AppRoutes.Settings}
                      className="font-semibold text-primary-700 hover:text-primary-900"
                    >
                      Settings
                    </Link>{' '}
                    to tailor age and sex-sensitive reminders. Items that need
                    missing details are withheld.
                  </span>
                ) : actionCount > 0 ? (
                  <span>
                    {t(
                      actionCount === 1
                        ? '{count} item may need attention, going by your records and profile.'
                        : '{count} items may need attention, going by your records and profile.',
                    ).replace('{count}', `${actionCount}`)}
                  </span>
                ) : (
                  <span>
                    {t('You appear up to date on tracked preventive care.')}
                  </span>
                )}
              </div>

              {hasLimitedProfile && reminders.length === 0 && (
                <Placeholder text="Add a birth date in Settings to evaluate preventive-care reminders." />
              )}

              {STATUS_ORDER.map((key) => {
                const items = grouped.get(key);
                if (!items || items.length === 0) return null;
                const meta = STATUS_META[key];
                return (
                  <section key={key}>
                    <div className="mb-1.5 flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${meta.dot}`}
                      />
                      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
                        {t(meta.label)} ({items.length})
                      </h2>
                    </div>
                    <div className="grid gap-2">
                      {items.map((reminder) => (
                        <ReminderCard
                          key={reminder.rule.id}
                          reminder={reminder}
                          onDismiss={dismissReminder}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}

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
                    Reset
                  </button>
                </div>
              )}

              <p className="text-xs text-gray-600">
                Simplified general-population guidance for demonstration —
                always follow your clinician's recommendations.
              </p>
            </>
          )}
        </div>
      </div>
    </AppPage>
  );
}

function ReminderCard({
  reminder,
  onDismiss,
}: {
  reminder: Reminder;
  onDismiss: (ruleId: string) => void;
}) {
  const meta = STATUS_META[reminder.status];
  const actionable = reminder.status === 'overdue' || reminder.status === 'due';
  return (
    <article className="rounded-md bg-white p-3 shadow-sm ring-1 ring-gray-200">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-sm font-semibold text-gray-900">
              {reminder.rule.title}
            </h3>
            <span className="inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600">
              {reminder.rule.category}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-gray-600">{reminder.rule.info}</p>
        </div>
        <span
          className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${meta.badge}`}
        >
          {meta.label}
        </span>
      </div>
      {/* Status line and actions share a row: the actions already stand 36px
          tall, so a separate divided footer only added dead height. */}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
        <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
          <ShieldCheckIcon className="h-4 w-4 shrink-0" />
          {reminder.summary}
        </p>
        {actionable && (
          <div className="flex items-center gap-1">
            <Link
              to={addRecordTarget(reminder.rule)}
              className="bg-primary hover:bg-primary-700 inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-white shadow-sm"
            >
              <PlusIcon className="h-4 w-4" />
              Log record
            </Link>
            <button
              type="button"
              onClick={() => onDismiss(reminder.rule.id)}
              className="inline-flex min-h-9 items-center rounded-md px-3 text-xs font-semibold text-gray-500 hover:bg-gray-100 hover:text-gray-700"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

function Placeholder({ text }: { text: string }) {
  return (
    <div className="rounded-md bg-white p-8 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">
      {text}
    </div>
  );
}
