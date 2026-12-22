import { Link } from 'react-router-dom';

import { Routes as AppRoutes } from '../../../Routes';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { AppPage } from '../../../shared/components/AppPage';
import { GenericBanner } from '../../../shared/components/GenericBanner';

/**
 * Shown at `/assistant` when the assistant is switched off.
 *
 * The route used to `<Navigate>` to Settings instead, which dropped anyone
 * following a bookmark or a shared link onto a page they had not asked for,
 * scrolled to the top of a long list of unrelated switches, with nothing to
 * say why. The same silent-redirect shape `NotFoundPage` was written to
 * replace.
 */
export function AssistantDisabledPage() {
  const { t } = useInterfaceLanguage();

  return (
    <AppPage banner={<GenericBanner text={t('Mere Assistant')} />}>
      <div className="h-full overflow-y-auto bg-gray-50">
        <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-4 px-4 py-8 pb-24 sm:px-6">
          <div className="rounded-md bg-white p-6 shadow-sm ring-1 ring-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              {t('The assistant is switched off')}
            </h2>
            <p className="mt-2 text-sm text-gray-700">
              {t(
                'It answers questions about your records using an AI model. To use it, turn on Mere Assistant under Experimental features in Settings.',
              )}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to={AppRoutes.Settings}
                className="bg-primary hover:bg-primary-700 inline-flex min-h-9 items-center rounded-md px-4 text-sm font-semibold text-white shadow-sm"
              >
                {t('Open Settings')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </AppPage>
  );
}
