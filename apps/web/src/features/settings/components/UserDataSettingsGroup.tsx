import {
  handleJSONDataImport,
  useRxDb,
} from '../../../app/providers/RxDbProvider';
import { DatabaseCollections } from '../../../app/providers/DatabaseCollections';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNotificationDispatch } from '../../../app/providers/NotificationProvider';
import { SubmitHandler, useForm } from 'react-hook-form';
import { ButtonLoadingSpinner } from '../../connections/components/ButtonLoadingSpinner';
import { getFileFromFileList } from '../../../shared/utils/FileUtils';
import { RxDatabase } from 'rxdb';
import {
  checkIfPersistentStorageAvailable,
  checkIfPersistentStorageEnabled,
  getStorageQuota,
  requestPersistentStorage,
} from '../../../shared/utils/storagePermissionUtils';
import {
  exportEmrpkgFromRxDb,
  importEmrpkgToRxDb,
  inspectEmrpkg,
} from '../../../services/emrpkg';
import { backfillSourceDocumentLinks } from '../../../repositories/sourceLinkBackfill';
import React from 'react';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { StylizedSelect } from '../../../shared/components/StylizedSelect';
import { Disclosure } from '../../../shared/components/Disclosure';
import { SettingsSection } from './SettingsSection';

export type ImportFields = {
  backup?: FileList;
};

export const exportData = (
  db: RxDatabase<DatabaseCollections>,
  setFileDownloadLink: (blob: string) => void,
) => {
  return db.exportJSON().then((json) => {
    console.debug('UserDataSettingsGroup: Exporting data:', json);
    const jsonData = JSON.stringify(json);
    const blobUrl = URL.createObjectURL(
      new Blob([jsonData], { type: 'application/json' }),
    );
    setFileDownloadLink(blobUrl);
    return blobUrl;
  });
};

export const handleImport = (
  fields: ImportFields,
  db: RxDatabase<DatabaseCollections>,
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const file = getFileFromFileList(fields.backup);
    if (file && file instanceof File) {
      const reader = new FileReader();
      reader.onload = function (event) {
        const jsonData = event.target?.result as string;
        if (jsonData) {
          handleJSONDataImport(jsonData, db)
            .then((result) => {
              resolve(result);
            })
            .catch((error) => {
              reject(error);
            });
        } else {
          reject(Error('The file was empty or unable to be read'));
        }
      };
      reader.onerror = function (error) {
        reject(
          Error('There was an error importing your data' + error.target?.error),
        );
      };
      reader.readAsText(file);
    } else {
      reject(
        Error(
          'There was an error importing your data: Unable to parse file from file list',
        ),
      );
    }
  });
};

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

/**
 * Bytes in the unit a reader would use, which the storage line used to do
 * inline twice — once for what is used and once for what is available.
 */
function formatBytes(bytes: number): string {
  const gigabyte = 1024 * 1024 * 1024;
  return bytes >= gigabyte
    ? `${(bytes / gigabyte).toFixed(2)} GB`
    : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function UserDataSettingsGroup() {
  const { t } = useInterfaceLanguage();
  const db = useRxDb(),
    [fileDownloadLink, setFileDownloadLink] = useState(''),
    notifyDispatch = useNotificationDispatch(),
    [backupInProgress, setBackupInProgress] = useState(false),
    [quotaDetails, setQuotaDetails] = useState({} as StorageEstimate),
    [hasPersistentStorageEnabled, setHasPersistentStorageEnabled] =
      useState(false);

  const clickDownloadRef = useRef<HTMLAnchorElement | null>(null);

  // ─── .emrpkg state ─────────────────────────────────────────────────────────
  const [emrpkgPassphrase, setEmrpkgPassphrase] = useState('');
  const [emrpkgEncrypt, setEmrpkgEncrypt] = useState(false);
  const [emrpkgUseWebauthn, setEmrpkgUseWebauthn] = useState(false);
  const [emrpkgDownloadUrl, setEmrpkgDownloadUrl] = useState('');
  const [emrpkgDownloadName, setEmrpkgDownloadName] = useState('');
  const [emrpkgBusy, setEmrpkgBusy] = useState(false);
  const [emrpkgImportMode, setEmrpkgImportMode] = useState<'merge' | 'replace'>(
    'merge',
  );
  const emrpkgDownloadRef = useRef<HTMLAnchorElement | null>(null);
  const emrpkgImportRef = useRef<HTMLInputElement | null>(null);

  const handleEmrpkgExport = useCallback(async () => {
    if (emrpkgEncrypt && !emrpkgUseWebauthn && !emrpkgPassphrase) {
      notifyDispatch({
        type: 'set_notification',
        message: 'Enter a passphrase, use a passkey, or uncheck encryption.',
        variant: 'error',
      });
      return;
    }
    setEmrpkgBusy(true);
    try {
      const useWebauthn = emrpkgEncrypt && emrpkgUseWebauthn;
      const bytes = await exportEmrpkgFromRxDb(db, {
        passphrase:
          emrpkgEncrypt && !emrpkgUseWebauthn ? emrpkgPassphrase : undefined,
        useWebauthn,
      });
      const blob = new Blob([bytes], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const name = `mere_export_${ts}${emrpkgEncrypt ? '.enc' : ''}.emrpkg`;
      setEmrpkgDownloadUrl(url);
      setEmrpkgDownloadName(name);
      // schedule click after state has flushed
      setTimeout(() => emrpkgDownloadRef.current?.click(), 0);
      notifyDispatch({
        type: 'set_notification',
        message: `${
          emrpkgEncrypt ? 'Encrypted' : 'Unencrypted'
        } export ready (${(bytes.byteLength / 1024 / 1024).toFixed(2)} MB)`,
        variant: 'success',
      });
    } catch (e) {
      notifyDispatch({
        type: 'set_notification',
        message: `Export failed: ${(e as Error).message}`,
        variant: 'error',
      });
    } finally {
      setEmrpkgBusy(false);
    }
  }, [db, emrpkgEncrypt, emrpkgPassphrase, emrpkgUseWebauthn, notifyDispatch]);

  const handleEmrpkgImport = useCallback(
    async (file: File) => {
      setEmrpkgBusy(true);
      try {
        const bytes = await readFileAsBytes(file);
        const info = await inspectEmrpkg(bytes);
        const needsPassphrase = info.encrypted && info.kdf !== 'webauthn-prf';
        if (needsPassphrase && !emrpkgPassphrase) {
          notifyDispatch({
            type: 'set_notification',
            message: 'This package is encrypted. Enter a passphrase first.',
            variant: 'error',
          });
          setEmrpkgBusy(false);
          return;
        }
        if (info.kdf === 'webauthn-prf') {
          notifyDispatch({
            type: 'set_notification',
            message:
              'This package is passkey-protected. Confirm with your passkey.',
            variant: 'info',
          });
        }
        const { counts, unknownTables } = await importEmrpkgToRxDb(bytes, db, {
          passphrase: needsPassphrase ? emrpkgPassphrase : undefined,
          replace: emrpkgImportMode === 'replace',
        });
        const total = Object.values(counts).reduce<number>(
          (a, b) => a + (b ?? 0),
          0,
        );
        const extra = unknownTables.length
          ? ` (skipped: ${unknownTables.join(', ')})`
          : '';
        // A merge only adds clinical documents, and every record screen now
        // refreshes from the collection itself (RecordChangeBridge), so there
        // is nothing left for a reload to do. Replacing swaps the whole
        // database — profile and connections included — out from under
        // providers that read them once, so that path still restarts the app.
        const replaced = emrpkgImportMode === 'replace';
        notifyDispatch({
          type: 'set_notification',
          message: `Imported ${total} records${extra}.${
            replaced ? ' Reloading…' : ''
          }`,
          variant: 'success',
        });
        if (replaced) setTimeout(() => window.location.reload(), 1500);
      } catch (e) {
        notifyDispatch({
          type: 'set_notification',
          message: `Import failed: ${(e as Error).message}`,
          variant: 'error',
        });
      } finally {
        setEmrpkgBusy(false);
      }
    },
    [db, emrpkgImportMode, emrpkgPassphrase, notifyDispatch],
  );

  const handleRepairSourceLinks = useCallback(async () => {
    setEmrpkgBusy(true);
    try {
      const { linked } = await backfillSourceDocumentLinks(db);
      notifyDispatch({
        type: 'set_notification',
        message: linked
          ? `Linked ${linked} record${linked === 1 ? '' : 's'} to their source documents.`
          : `No records needed linking.`,
        variant: 'success',
      });
    } catch (e) {
      notifyDispatch({
        type: 'set_notification',
        message: `Repair failed: ${(e as Error).message}`,
        variant: 'error',
      });
    } finally {
      setEmrpkgBusy(false);
    }
  }, [db, notifyDispatch]);

  const importData: SubmitHandler<ImportFields> = useCallback(
    async (fields) => {
      setBackupInProgress(true);
      try {
        const message = await handleImport(fields, db);
        setBackupInProgress(false);
        notifyDispatch({
          type: 'set_notification',
          message: `${message}, this webpage will be reloaded automatically`,
          variant: 'success',
        });
        setTimeout(() => window.location.reload(), 2000);
      } catch (e) {
        setBackupInProgress(false);
        notifyDispatch({
          type: 'set_notification',
          message: (e as Error).message,
          variant: 'error',
        });
      }
    },
    [db, notifyDispatch],
  );

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({
    defaultValues: { backup: undefined },
  });
  const backupFile = watch('backup');
  const formref = useRef<HTMLFormElement>(null);

  const file = getFileFromFileList(backupFile);
  const importButtonText = !file
    ? t('Select backup file')
    : file instanceof File
      ? file.name
      : t('File selected');

  useEffect(() => {
    if (backupFile) {
      formref.current?.dispatchEvent(new Event('submit', { cancelable: true }));
    }
  }, [backupFile]);

  useEffect(() => {
    if (checkIfPersistentStorageAvailable()) {
      getStorageQuota().then((quota) => {
        setQuotaDetails(quota);
      });

      checkIfPersistentStorageEnabled().then((result) => {
        setHasPersistentStorageEnabled(result);
      });
    }
  }, []);

  return (
    <SettingsSection
      id="data"
      title={t('Data')}
      description={t('Back up, restore or move your records.')}
      folded
    >
      <ul className="divide-y divide-gray-200">
        <li className="flex items-center pb-4">
          <div className="flex flex-1 flex-col">
            <h2 className="text-base font-semibold text-gray-900">
              {t('Export data')}
            </h2>
            <p className="text-sm text-gray-600">
              {t('A backup file of everything, to import again later.')}
            </p>
          </div>
          {!fileDownloadLink ? (
            <button
              type="button"
              className="bg-primary-600 hover:bg-primary-700 focus:ring-primary-500 relative ms-4 inline-flex flex-shrink-0 cursor-pointer items-center rounded-md border border-transparent px-4 py-2 text-sm font-medium text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2"
              onClick={() => {
                exportData(db, setFileDownloadLink).then((link) => {
                  if (link) {
                    clickDownloadRef.current?.click();
                  }
                });
              }}
            >
              <p className="font-bold">{t('Start Export')}</p>
            </button>
          ) : (
            <a
              type="button"
              className="bg-green-600 hover:bg-green-700 focus:ring-green-500 relative ms-4 inline-flex flex-shrink-0 cursor-pointer items-center rounded-md border border-transparent px-4 py-2 text-sm font-medium text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2"
              ref={clickDownloadRef}
              target="_blank"
              rel="noreferrer"
              id="downloadLink"
              download={`mere_export_${new Date().toISOString()}.json`}
              href={fileDownloadLink}
            >
              {t('Download')}
            </a>
          )}
        </li>
        <li className="flex items-center py-4">
          <div className="flex flex-1 flex-col">
            <h2 className="text-base font-semibold text-gray-900">
              {t('Import data')}
            </h2>
            <p className="text-sm text-gray-600">
              {t('Import previously exported data')}
            </p>
          </div>
          <form
            ref={formref}
            onSubmit={handleSubmit(importData)}
            className="border-0"
          >
            <label className="bg-primary-600 hover:bg-primary-700 focus:ring-primary-500 relative ms-4 inline-flex flex-shrink-0 cursor-pointer items-center rounded-md border border-transparent px-4 py-2 text-sm font-bold  text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2">
              {importButtonText}
              <input
                type="file"
                id="profilePhoto"
                accept="application/json"
                className="hidden"
                {...register('backup', {
                  required: true,
                  validate: (value, formValues) => value !== undefined,
                })}
                aria-invalid={errors.backup ? 'true' : 'false'}
              />
              {errors.backup && (
                <p className="text-red-500">{`${errors.backup?.message}`}</p>
              )}
            </label>
            {file !== undefined && (
              <button
                type="submit"
                disabled={backupInProgress}
                className="relative ms-4 inline-flex flex-shrink-0 cursor-pointer items-center rounded-md border border-transparent bg-green-600 px-4 py-2 text-sm font-bold text-white shadow-sm  hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2 disabled:bg-gray-700"
              >
                {backupInProgress ? (
                  <>
                    <p className="pe-2">{t('Importing')}</p>
                    <ButtonLoadingSpinner />
                  </>
                ) : (
                  t('Start Import')
                )}
              </button>
            )}
          </form>
        </li>
        {/* ── .emrpkg package import/export ──────────────────────────── */}
        <li className="flex flex-col py-4">
          <div className="flex flex-col">
            <h2 className="text-base font-semibold text-gray-900">
              {t('Encrypted package (.emrpkg)')}
            </h2>
            <p className="text-sm text-gray-600">
              {t(
                'One file to move your records to another browser or device. You can lock it with a passphrase or a passkey.',
              )}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-9 items-center text-sm text-gray-800">
              <input
                type="checkbox"
                className="text-primary-600 focus:ring-primary-500 me-2 h-4 w-4 rounded border-gray-300"
                checked={emrpkgEncrypt}
                onChange={(e) => {
                  setEmrpkgEncrypt(e.target.checked);
                  if (!e.target.checked) setEmrpkgPassphrase('');
                }}
              />
              {t('Encrypt export')}
            </label>
            {emrpkgEncrypt && (
              <label className="inline-flex min-h-9 items-center text-sm text-gray-800">
                <input
                  type="checkbox"
                  className="text-primary-600 focus:ring-primary-500 me-2 h-4 w-4 rounded border-gray-300"
                  checked={emrpkgUseWebauthn}
                  onChange={(e) => setEmrpkgUseWebauthn(e.target.checked)}
                />
                {t('Use a passkey instead of a passphrase')}
              </label>
            )}
            <input
              type="password"
              aria-label={t('Passphrase for encrypted package')}
              placeholder={t('Passphrase for encrypted package')}
              disabled={emrpkgUseWebauthn}
              className="focus:ring-primary-500 focus:border-primary-500 block w-56 rounded-md border-gray-300 text-sm shadow-sm disabled:bg-gray-100 disabled:text-gray-400"
              value={emrpkgPassphrase}
              onChange={(e) => {
                setEmrpkgPassphrase(e.target.value);
                // A passphrase typed here used to be ignored unless the box
                // beside it was ticked, and the file went out readable.
                if (e.target.value) setEmrpkgEncrypt(true);
              }}
              autoComplete="new-password"
            />
            <button
              type="button"
              disabled={emrpkgBusy}
              onClick={handleEmrpkgExport}
              className="bg-primary-600 hover:bg-primary-700 focus:ring-primary-500 inline-flex items-center rounded-md border border-transparent px-4 py-2 text-sm font-bold text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:bg-gray-500"
            >
              {emrpkgBusy ? (
                <>
                  <span className="pe-2">{t('Working')}</span>
                  <ButtonLoadingSpinner />
                </>
              ) : (
                t(emrpkgEncrypt ? 'Export encrypted' : 'Export unencrypted')
              )}
            </button>
            {!emrpkgEncrypt && (
              <p className="w-full text-sm text-amber-900">
                {t(
                  'Without encryption, anyone who gets this file can read your records and use your saved portal sign-ins.',
                )}
              </p>
            )}
            <label className="inline-flex min-h-9 items-center text-sm text-gray-800">
              <span className="me-2 font-medium">{t('Import mode')}</span>
              <StylizedSelect
                value={emrpkgImportMode}
                onChange={(value) =>
                  setEmrpkgImportMode(value as 'merge' | 'replace')
                }
                className="min-w-44"
                buttonClassName="min-h-[34px] py-1.5"
                options={[
                  { value: 'merge', label: t('Add to this app') },
                  { value: 'replace', label: t('Replace everything') },
                ]}
              />
            </label>
            <button
              type="button"
              disabled={emrpkgBusy}
              onClick={() => emrpkgImportRef.current?.click()}
              className="inline-flex items-center rounded-md border border-transparent bg-green-700 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-700 focus:ring-offset-2 disabled:bg-gray-500"
            >
              {t('Import .emrpkg')}
            </button>
            <input
              ref={emrpkgImportRef}
              type="file"
              accept=".emrpkg,application/octet-stream,application/zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleEmrpkgImport(f);
                e.target.value = '';
              }}
            />
            <a
              ref={emrpkgDownloadRef}
              href={emrpkgDownloadUrl || undefined}
              download={emrpkgDownloadName || undefined}
              className="hidden"
            >
              download
            </a>
            <Disclosure
              title={t('Fix missing source documents')}
              className="basis-full"
            >
              <button
                type="button"
                disabled={emrpkgBusy}
                onClick={handleRepairSourceLinks}
                aria-describedby="repair-source-links-hint"
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:bg-gray-200"
              >
                {t('Repair source links')}
              </button>
              {/* On screen rather than in a `title`: a tooltip is the one place
                a phone cannot reach, and without it the button's name does not
                say what it repairs. */}
              <p
                id="repair-source-links-hint"
                className="mt-2 text-xs text-gray-600"
              >
                {t(
                  'Link records imported from an offline builder to their stored source documents',
                )}
              </p>
            </Disclosure>
          </div>
        </li>
        {/* Show storage usage  */}
        <li className="flex items-center py-4">
          <div className="me-2 flex flex-1 flex-col sm:me-4">
            <h2 className="text-base font-semibold text-gray-900">
              {t('Storage usage')}
            </h2>
            {/* show if persistent storage is enabled */}
            <p className="text-sm text-gray-600">
              {hasPersistentStorageEnabled
                ? t('Persistent storage is enabled.')
                : t(
                    'Persistent storage is not enabled - data may be cleared by the browser.',
                  )}
            </p>
            {/* Progress bar */}
            {quotaDetails.usage && quotaDetails.quota && (
              <div className="mt-2 h-2.5 w-full rounded-full bg-gray-200 dark:bg-gray-300">
                <div
                  className="bg-primary-500 h-2.5 min-w-[0.625rem] rounded-full"
                  style={{
                    width: `${
                      (quotaDetails.usage / quotaDetails.quota) * 100
                    }%`,
                  }}
                ></div>
              </div>
            )}
            <p className="pt-1 text-sm text-gray-800">
              {/* A format string, for the same reason the cache line above is
                  one: the sentence was assembled in English and could never be
                  looked up. */}
              {quotaDetails.usage && quotaDetails.quota
                ? t(
                    'You have used {used} out of {total} of total storage available.',
                  )
                    .replace('{used}', formatBytes(quotaDetails.usage))
                    .replace('{total}', formatBytes(quotaDetails.quota))
                : t('Storage quota not available.')}
            </p>
          </div>
          <div>
            {checkIfPersistentStorageAvailable() &&
              !hasPersistentStorageEnabled && (
                <button
                  onClick={() => {
                    requestPersistentStorage().then((result) => {
                      if (result) {
                        notifyDispatch({
                          type: 'set_notification',
                          message: `Persistent storage is enabled.`,
                          variant: 'success',
                        });
                      } else {
                        notifyDispatch({
                          type: 'set_notification',
                          message: `Persistent storage cannot be enabled. Try installing Mere as a PWA to enable persistent storage.`,
                          variant: 'error',
                        });
                      }
                      setHasPersistentStorageEnabled(result);
                    });
                  }}
                  className="bg-primary-600 hover:bg-primary-700 focus:ring-primary-500 relative mt-2 inline-flex flex-shrink-0 cursor-pointer items-center rounded-md border border-transparent px-4 py-2 text-sm font-bold text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2"
                >
                  Enable
                </button>
              )}
          </div>
        </li>
      </ul>
    </SettingsSection>
  );
}
