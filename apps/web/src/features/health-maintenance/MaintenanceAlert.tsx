import { Link } from 'react-router-dom';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';

import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { Routes as AppRoutes } from '../../Routes';
import { useMaintenanceActionCount } from './useReminders';

/**
 * The line in Alerts for care that is due, or nothing. Its own file so the
 * vaccine and screening rules load when Alerts opens, not with the app.
 */
export default function MaintenanceAlert({
  hasNotifications,
  onOpen,
}: {
  hasNotifications: boolean;
  onOpen: () => void;
}) {
  const { t } = useInterfaceLanguage();
  const count = useMaintenanceActionCount();

  if (count === 0) {
    return hasNotifications ? null : (
      <p className="px-4 py-10 text-center text-sm text-gray-500">
        {t("You're all caught up.")}
      </p>
    );
  }
  return (
    <Link
      to={AppRoutes.HealthMaintenance}
      onClick={onOpen}
      className="flex items-start gap-3 border-b border-gray-100 px-4 py-3 hover:bg-gray-50"
    >
      <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
      <span className="min-w-0 text-sm">
        <span className="block font-semibold text-gray-900">
          {t('Health maintenance')}
        </span>
        <span className="block text-gray-700">
          {t(
            count === 1
              ? '{count} vaccine or check-up may be due'
              : '{count} vaccines or check-ups may be due',
          ).replace('{count}', `${count}`)}
        </span>
      </span>
    </Link>
  );
}
