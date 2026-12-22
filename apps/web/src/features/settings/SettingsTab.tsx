import { BundleEntry, Patient } from 'fhir/r2';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RxDatabase, RxDocument } from 'rxdb';

import { AppPage } from '../../shared/components/AppPage';
import { GenericBanner } from '../../shared/components/GenericBanner';
import { DatabaseCollections } from '../../app/providers/DatabaseCollections';
import { AboutMereSettingsGroup } from './components/AboutMereSettingsGroup';
import { DeveloperSettingsGroup } from './components/DeveloperSettingsGroup';
import { PrivacyAndSecuritySettingsGroup } from './components/PrivacyAndSecuritySettingsGroup';
import { SettingsSection } from './components/SettingsSection';
import { UserCard } from './components/UserCard';
import { UserDataSettingsGroup } from './components/UserDataSettingsGroup';
import { TerminologySettingsGroup } from './components/TerminologySettingsGroup';
import { InterfaceLanguageSettingsGroup } from './components/InterfaceLanguageSettingsGroup';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { ExperimentalSettingsGroup } from './components/ExperimentalSettingsGroup';
import { MedicationInteractionSettingsGroup } from './components/MedicationInteractionSettingsGroup';
import { AddUserModal } from './components/AddUserModal';
import { UserSwitchModal } from './components/UserSwitchModal';
import { UserSwitchDrawer } from './components/UserSwitchDrawer';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { useRxDb } from '../../app/providers/RxDbProvider';
import { useNotificationDispatch } from '../../app/providers/NotificationProvider';
import { importEmrpkgToRxDb, inspectEmrpkg } from '../../services/emrpkg';
import { useIsDesktop } from '../../shared/hooks/useIsDesktop';
import {
  SettingsPanels,
  scrollSettingsSectionIntoView,
} from './components/SettingsPanels';
import { AdvancedToolsSettingsGroup } from './components/AdvancedToolsSettingsGroup';

export function fetchPatientRecords(
  db: RxDatabase<DatabaseCollections>,
  user_id: string,
) {
  return db.clinical_documents
    .find({
      selector: {
        'data_record.resource_type': `patient`,
        user_id: user_id,
      },
      sort: [{ 'metadata.date': 'desc' }],
    })
    .exec()
    .then((list) => {
      const lst = list as unknown as RxDocument<
        ClinicalDocument<BundleEntry<Patient>>
      >[];
      return lst;
    });
}

export function parseGivenName(
  item: ClinicalDocument<BundleEntry<Patient>>,
): string | undefined {
  return item?.data_record.raw.resource?.name?.[0].given?.[0];
}

export function parseFamilyName(
  item: ClinicalDocument<BundleEntry<Patient>>,
): string | undefined {
  return item?.data_record.raw.resource?.name?.[0].family?.[0];
}

export function parseEmail(
  item: ClinicalDocument<BundleEntry<Patient>>,
): string | undefined {
  return item?.data_record.raw.resource?.telecom?.find(
    (x) => x.system === 'email',
  )?.value;
}

export function parseBirthday(
  item: ClinicalDocument<BundleEntry<Patient>>,
): string | undefined {
  return item?.data_record.raw.resource?.birthDate;
}

export function parseGender(
  item: ClinicalDocument<BundleEntry<Patient>>,
): string | undefined {
  return item?.data_record.raw.resource?.gender;
}

function readFileAsBytes(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const buf = e.target?.result;
      if (buf instanceof ArrayBuffer) resolve(new Uint8Array(buf));
      else reject(new Error('Unable to read file'));
    };
    reader.onerror = (e) =>
      reject(new Error('File read error: ' + e.target?.error));
    reader.readAsArrayBuffer(file);
  });
}

const SettingsTab: React.FC = () => {
  const { t } = useInterfaceLanguage();
  const db = useRxDb();
  const notifyDispatch = useNotificationDispatch();
  const { pathname, hash, key } = useLocation();
  const [showUserSwitcher, setShowUserSwitcher] = useState(false);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const isDesktop = useIsDesktop();
  const importUserProfileRef = useRef<HTMLInputElement | null>(null);
  const settingsScrollRef = useRef<HTMLDivElement>(null);

  const handleUserProfileImport = useCallback(
    async (file: File) => {
      if (!db) {
        notifyDispatch({
          type: 'set_notification',
          message: t('Import failed: database is not ready yet.'),
          variant: 'error',
        });
        return;
      }

      try {
        const bytes = await readFileAsBytes(file);
        const info = await inspectEmrpkg(bytes);
        if (info.encrypted) {
          notifyDispatch({
            type: 'set_notification',
            message: t(
              'This user profile package is encrypted. Open Advanced settings, then Data, to import it with a passphrase.',
            ),
            variant: 'error',
          });
          return;
        }

        const { counts, unknownTables } = await importEmrpkgToRxDb(bytes, db, {
          replace: false,
        });
        const total = Object.values(counts).reduce<number>(
          (a, b) => a + (b ?? 0),
          0,
        );
        const extra = unknownTables.length
          ? ` ${t('Skipped')}: ${unknownTables.join(', ')}.`
          : '';
        notifyDispatch({
          type: 'set_notification',
          message: `${t('Imported user profile')}: ${total} ${t('records')}.${extra} ${t('Reloading...')}`,
          variant: 'success',
        });
        setShowUserSwitcher(false);
        setTimeout(() => window.location.reload(), 1500);
      } catch (e) {
        notifyDispatch({
          type: 'set_notification',
          message: `${t('Import failed')}: ${(e as Error).message}`,
          variant: 'error',
        });
      }
    },
    [db, notifyDispatch, t],
  );

  const openUserProfileImport = useCallback(() => {
    importUserProfileRef.current?.click();
  }, []);

  useEffect(() => {
    if (!hash) return;
    const timer = setTimeout(() => {
      const id = hash.replace('#', '');
      // Experimental and developer groups are intentionally absent until
      // enabled. Keep their existing links useful by exposing that control.
      const element =
        document.getElementById(id) ??
        (id === 'experimental' || id === 'developer'
          ? document.getElementById('advanced-tools')
          : null);
      const container = settingsScrollRef.current;
      if (element && container) {
        scrollSettingsSectionIntoView(
          container,
          element,
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'auto'
            : 'smooth',
        );
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [pathname, hash, key]);

  return (
    <AppPage
      banner={<GenericBanner text={t('Settings')} />}
      contentClassName="overflow-y-hidden bg-gray-50"
    >
      <div
        ref={settingsScrollRef}
        className="h-full overflow-y-auto overscroll-contain"
      >
        <div className="page-column flex flex-col gap-y-4 px-4 pb-20 pt-4 sm:px-6 sm:pb-6 lg:px-8">
          <SettingsPanels
            scrollContainerRef={settingsScrollRef}
            basic={
              <>
                <SettingsSection
                  id="about-me"
                  title={t('About me')}
                  action={
                    <button
                      type="button"
                      onClick={() => setShowUserSwitcher(true)}
                      className="text-primary-600 hover:text-primary-700 hover:bg-primary-50 -me-2 inline-flex min-h-9 items-center rounded-md px-3 text-sm font-medium transition-colors"
                    >
                      {t('Switch or add a person')}
                    </button>
                  }
                >
                  <UserCard />
                </SettingsSection>
                <InterfaceLanguageSettingsGroup />
                <PrivacyAndSecuritySettingsGroup />
                <AboutMereSettingsGroup />
              </>
            }
            advanced={
              <>
                <TerminologySettingsGroup />
                <MedicationInteractionSettingsGroup />
                <UserDataSettingsGroup />
                <AdvancedToolsSettingsGroup />
                <ExperimentalSettingsGroup />
                <DeveloperSettingsGroup />
              </>
            }
          />
        </div>
      </div>

      {isDesktop ? (
        <UserSwitchModal
          open={showUserSwitcher}
          onClose={() => setShowUserSwitcher(false)}
          onAddNewUser={() => {
            setShowUserSwitcher(false);
            setAddUserOpen(true);
          }}
          onImportProfile={openUserProfileImport}
        />
      ) : (
        <UserSwitchDrawer
          open={showUserSwitcher}
          onClose={() => setShowUserSwitcher(false)}
          onAddNewUser={() => {
            setShowUserSwitcher(false);
            setAddUserOpen(true);
          }}
          onImportProfile={openUserProfileImport}
        />
      )}

      <AddUserModal
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        switchToNewUser
      />

      <input
        ref={importUserProfileRef}
        type="file"
        accept=".emrpkg,application/octet-stream,application/zip"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            handleUserProfileImport(file);
          }
          event.target.value = '';
        }}
      />
    </AppPage>
  );
};

export default SettingsTab;
