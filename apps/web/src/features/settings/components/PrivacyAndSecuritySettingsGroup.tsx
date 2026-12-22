import {
  getInternalLokiStorage,
  getStorageAdapter,
  initEncryptedRxDb,
  initUnencrypedRxDb,
  useRxDb,
} from '../../../app/providers/RxDbProvider';
import {
  useRawUserPreferences,
  useUserPreferences,
} from '../../../app/providers/UserPreferencesProvider';
import { useCallback, useState } from 'react';
import {
  useLocalConfig,
  useUpdateLocalConfig,
} from '../../../app/providers/LocalConfigProvider';
import { Modal } from '../../../shared/components/Modal';
import { ModalHeader } from '../../../shared/components/ModalHeader';
import { CryptedIndexedDBAdapter } from 'sylviejs/storage-adapter/crypted-indexeddb-adapter';
import { ButtonLoadingSpinner } from '../../connections/components/ButtonLoadingSpinner';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { SettingsSection } from './SettingsSection';
import { PrivacyControls } from './PrivacyControls';

export function PrivacyAndSecuritySettingsGroup() {
  const { t } = useInterfaceLanguage();
  const userPreferences = useUserPreferences();
  const rawUserPreferences = useRawUserPreferences();
  const localConfig = useLocalConfig();
  const [showPasswordPrompModal, setShowPasswordPromptModal] = useState(false);
  const [showDecryptConfirmModal, setShowDecryptConfirmModal] = useState(false);

  if (userPreferences === undefined || rawUserPreferences === undefined) {
    return null;
  }

  return (
    <SettingsSection
      id="privacy-and-security"
      title={t('Privacy and security')}
    >
      <PrivacyControls
        onTogglePassword={() =>
          localConfig.use_encrypted_database
            ? setShowDecryptConfirmModal(true)
            : // Encrypting needs a password to encrypt with.
              setShowPasswordPromptModal(true)
        }
      />
      <DatabasePasswordModal
        toggleModal={showPasswordPrompModal}
        setToggleModal={setShowPasswordPromptModal}
      />
      <PasswordPromptModal
        toggleModal={showDecryptConfirmModal}
        setToggleModal={setShowDecryptConfirmModal}
      />
    </SettingsSection>
  );
}

/**
 * Modal that asks for confirmation if a user wants to decrypt their database and remove the password. This is shown when the user untoggles encrypted storage.
 */
function PasswordPromptModal({
  toggleModal,
  setToggleModal,
}: {
  toggleModal: boolean;
  setToggleModal: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { t } = useInterfaceLanguage();
  const updateLocalConfig = useUpdateLocalConfig();
  const db = useRxDb();
  const [isProcessing, setIsProcessing] = useState(false);

  const migrateFromEncryptedToUnencrypted = useCallback(async () => {
    // Migrate current RxDB encrypted database to unencrypted database, as seen in RxDBProvider.tsx
    // Export current database
    try {
      console.debug(
        'PrivacyAndSecuritySettingsGroup: Migrating from encrypted to unencrypted database',
      );
      const internalStorageAdapter = (await getStorageAdapter(
        db,
      )) as CryptedIndexedDBAdapter;
      const internalDb = await getInternalLokiStorage(db);

      console.debug(
        'PrivacyAndSecuritySettingsGroup: Forcing final write of Loki memory to idb',
      );
      // Force final write of Loki memory to idb
      await new Promise<void>((resolve, reject) =>
        internalDb.saveDatabase((res) => {
          if (res?.success === true) {
            resolve();
          } else if (res) {
            reject(res);
            console.error("'PrivacyAndSecuritySettingsGroup: " + res);
          } else {
            resolve();
          }
        }),
      );

      console.debug(
        'PrivacyAndSecuritySettingsGroup: Exporting current database',
      );
      const json = await db.exportJSON();

      for (const collectionName in json.collections) {
        if (json.collections[collectionName].docs.length === 0) {
          delete json.collections[collectionName];
        }
      }

      console.debug(
        'PrivacyAndSecuritySettingsGroup: Creating new unencrypted database',
      );
      // Create new unencrypted database
      const newDb = await initUnencrypedRxDb();

      console.debug(
        'PrivacyAndSecuritySettingsGroup: Importing data into new unencrypted database',
      );
      // Import data into new database
      await newDb.importJSON(json);
      // Update local config to use unencrypted database

      console.debug(
        'PrivacyAndSecuritySettingsGroup: Deleting old encrypted database',
      );
      await db.remove();
      // We need to fully delete the underlying encrypted loki storage adapter, or we will have issues with re-encrypting the database later
      await (
        internalStorageAdapter as CryptedIndexedDBAdapter
      ).deleteDatabaseAsync('mere_db.db');

      updateLocalConfig({
        use_encrypted_database: false,
      });

      setToggleModal(false);

      setTimeout(() => window.location.reload(), 0);
    } catch (e) {
      console.error(e);
    }
  }, [db, setToggleModal, updateLocalConfig]);

  return (
    <Modal open={toggleModal} setOpen={() => setToggleModal(false)}>
      <ModalHeader
        title={t('Remove password and decrypt data')}
        subtitle={t(
          'Are you sure you want to remove your password? This will decrypt your medical records and you will no longer be prompted to provide a password before seeing your medical records.',
        )}
        setClose={isProcessing ? undefined : () => setToggleModal(false)}
      />
      <div className="flex flex-shrink-0 justify-end px-4 py-4">
        <button
          type="button"
          disabled={isProcessing}
          className="focus:ring-primary-500 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:bg-gray-300"
          onClick={() => setToggleModal(false)}
        >
          {t('Cancel')}
        </button>
        <button
          type="button"
          className=" bg-primary-600 hover:bg-primary-700 focus:ring-primary-500 ms-4 inline-flex justify-center rounded-md border border-transparent px-4 py-2 align-middle text-sm font-medium text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:bg-gray-300 disabled:text-gray-800"
          disabled={isProcessing}
          onClick={async () => {
            setIsProcessing(true);
            await migrateFromEncryptedToUnencrypted();
            setIsProcessing(false);
          }}
        >
          <p className={`${isProcessing ? 'me-2' : ''}`}>
            {t('Remove Password')}
          </p>
          {isProcessing && <ButtonLoadingSpinner />}
        </button>
      </div>
    </Modal>
  );
}

/**
 * Create a modal that allows users to set a password for their database. This is shown when the user enables encrypted storage.
 */
function DatabasePasswordModal({
  toggleModal,
  setToggleModal,
}: {
  toggleModal: boolean;
  setToggleModal: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { t } = useInterfaceLanguage();
  const [password, setPassword] = useState('');
  const [isSettingPassword, setIsSettingPassword] = useState(false);
  const updateLocalConfig = useUpdateLocalConfig();
  const db = useRxDb();

  const submitPassword = useCallback(
    async (password: string) => {
      setIsSettingPassword(true);
      // Migrate current RxDB Dexie database to encrypted database, as seen in RxDBProvider.tsx
      // Export current database
      const json = await db.exportJSON();

      // // if a collection is empty, delete it. Empty collections throw on import in RxDB
      for (const collectionName in json.collections) {
        if (json.collections[collectionName].docs.length === 0) {
          delete json.collections[collectionName];
        }
      }

      try {
        // // Create new encrypted database
        console.debug(
          'PrivacyAndSecuritySettingsGroup: Creating new encrypted database',
        );
        const newEnryptedDb = await initEncryptedRxDb(password);

        console.debug(
          'PrivacyAndSecuritySettingsGroup: Importing data into new encrypted database',
        );
        await newEnryptedDb.importJSON(json);
        console.debug(
          'PrivacyAndSecuritySettingsGroup: Saving new encrypted database to idb',
        );
        const internalDb = await getInternalLokiStorage(newEnryptedDb);

        console.debug(
          'PrivacyAndSecuritySettingsGroup: Forcing final write of Loki memory to idb',
        );

        // Force final write of Loki memory to idb after import
        await new Promise<void>((resolve, reject) =>
          internalDb.saveDatabase((res) => {
            console.debug('PrivacyAndSecuritySettingsGroup: Saving: ' + res);
            if (res?.success === true) {
              resolve();
            } else if (res) {
              reject(res);
              console.error("'PrivacyAndSecuritySettingsGroup: " + res);
            } else {
              resolve();
            }
          }),
        );

        console.debug('PrivacyAndSecuritySettingsGroup: Completed migration');
      } catch (e) {
        console.error(e);
      }

      // // Import data into new database

      // Update local config to use encrypted database
      updateLocalConfig({
        use_encrypted_database: true,
      });

      setIsSettingPassword(true);

      setToggleModal(false);
      setTimeout(() => window.location.reload(), 0);
    },
    [db, setToggleModal, updateLocalConfig],
  );

  return (
    <Modal open={toggleModal} setOpen={() => setToggleModal(false)}>
      <ModalHeader
        title={t('Set encryption password')}
        subtitle={t(
          'Set a password to encrypt your medical records with. Note that forgetting your password will prevent you from accessing your data permanently.',
        )}
        setClose={() => setToggleModal(false)}
      />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await submitPassword(password);
        }}
        className="w-full"
      >
        <div className="flex w-full flex-shrink-0 justify-end px-4 py-4">
          <div className="w-full">
            <label
              htmlFor="password"
              className="text-primary-900 block text-sm font-medium leading-6"
            >
              {t('Password')}
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
              className="focus:ring-primary-600 text-primary-900 block w-full rounded-md border-0 py-1.5 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-700 focus:ring-2 focus:ring-inset sm:text-sm sm:leading-6"
            />
          </div>
        </div>
        <div className="flex flex-shrink-0 justify-end px-4 py-4">
          <button
            type="button"
            disabled={isSettingPassword}
            className="focus:ring-primary-500 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:bg-gray-300 disabled:text-gray-800"
            onClick={() => setToggleModal(false)}
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            disabled={isSettingPassword}
            className="bg-primary-600 hover:bg-primary-700 focus:ring-primary-500 ms-4 inline-flex justify-center rounded-md border border-transparent px-4 py-2 text-sm font-medium text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:bg-gray-300 disabled:text-gray-800"
          >
            <p className={`${isSettingPassword ? 'me-2' : ''}`}>
              {t('Set Password')}
            </p>
            {isSettingPassword && <ButtonLoadingSpinner />}
          </button>
        </div>
      </form>
    </Modal>
  );
}
