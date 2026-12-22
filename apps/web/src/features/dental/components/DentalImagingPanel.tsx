import { Link } from 'react-router-dom';

import { Routes as AppRoutes } from '../../../Routes';
import { ImagingItem } from '../../imaging/types';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';

export function DentalImagingPanel({ items }: { items: ImagingItem[] }) {
  const { t } = useInterfaceLanguage();

  return (
    <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            {t('Dental imaging')}
          </h2>
        </div>
        <Link
          to={AppRoutes.Imaging}
          className="inline-flex min-h-9 shrink-0 items-center text-sm font-medium text-primary-700 hover:text-primary-900"
        >
          {t('Open imaging')}
        </Link>
      </div>
      {items.length > 0 ? (
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {items.slice(0, 6).map((item) => (
            <div key={item.id} className="rounded-md bg-gray-50 px-3 py-2">
              <p className="text-sm font-semibold text-gray-900">
                <bdi>{item.title}</bdi>
              </p>
              <p className="mt-1 text-xs text-gray-600">
                {[item.modality, item.bodySite, formatRecordDate(item.date, '')]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-gray-600">
          {t(
            'No dental X-rays or photos yet. Imaging records that mention teeth or the mouth will be listed here.',
          )}
        </p>
      )}
    </section>
  );
}
