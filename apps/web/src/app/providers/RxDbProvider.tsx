/* eslint-disable react/jsx-no-useless-fragment */
import React, {
  PropsWithChildren,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  addRxPlugin,
  createRxDatabase,
  RxDatabase,
  RxDocument,
  RxDumpDatabaseAny,
} from 'rxdb';
import { Transition } from '@headlessui/react';
import { RxDBDevModePlugin } from 'rxdb/plugins/dev-mode';
import { RxDBMigrationPlugin } from 'rxdb/plugins/migration';
import { RxDBJsonDumpPlugin } from 'rxdb/plugins/json-dump';
import { RxDBUpdatePlugin } from 'rxdb/plugins/update';
import { RxDBQueryBuilderPlugin } from 'rxdb/plugins/query-builder';
import { ClinicalDocumentSchema } from '../../models/clinical-document/ClinicalDocument.collection';
import { ConnectionDocumentSchema } from '../../models/connection-document/ConnectionDocument.collection';
import { UserDocumentSchema } from '../../models/user-document/UserDocument.collection';
import { UserPreferencesDocumentSchema } from '../../models/user-preferences/UserPreferences.collection';
import { UserDocumentMigrations } from '../../models/user-document/UserDocument.migration';
import { UserPreferencesMigrations } from '../../models/user-preferences/UserPreferences.migration';
import { getRxStorageDexie } from 'rxdb/plugins/dexie';
import { getRxStorageLoki } from 'rxdb/plugins/lokijs';
import { ClinicalDocumentMigrations } from '../../models/clinical-document/ClinicalDocument.migration';
import { useNotificationDispatch } from './NotificationProvider';
import { ConnectionDocumentMigrations } from '../../models/connection-document/ConnectionDocument.migration';
import { getRxStorageMemory } from 'rxdb/plugins/memory';
import { AppLoadingSkeleton } from './AppLoadingSkeleton';
import { CryptedIndexedDBAdapter } from 'sylviejs/storage-adapter/crypted-indexeddb-adapter';
import logo from '../../assets/img/white-logo.svg';
import { useLocalConfig } from './LocalConfigProvider';
import { SummaryPagePreferencesSchema } from '../../models/summary-page-preferences/SummaryPagePreferences.collection';
import { SummaryPagePreferencesMigrations } from '../../models/summary-page-preferences/SummaryPagePreferences.migration';
import { DatabaseCollections } from './DatabaseCollections';
import { isDemoMode } from '../../shared/utils/demoMode';
import { VectorStorageDocumentSchema } from '../../models/vector-storage-document/VectorStorageDocument.collection';
import { VectorStorageDocumentMigrations } from '../../models/vector-storage-document/VectorStorageDocument.migration';
import { USPSTFRecommendationDocumentSchema } from '../../models/uspstf-recommendation-document/USPSTFRecommendationDocument.collection';
import { InstanceConfigDocumentSchema } from '../../models/instance-config/InstanceConfig.collection';
import { NotificationSchema } from '../../models/notification/Notification.collection';
import { WorkflowRecordSchema } from '../../models/workflow-record/WorkflowRecord.collection';
import { ClinicalTimelineCommentSchema } from '../../models/clinical-timeline-comment/ClinicalTimelineComment.collection';
import { recordAuditEvent } from '../../features/audit/auditLog';

if (process.env.NODE_ENV === 'development') {
  addRxPlugin(RxDBDevModePlugin);
}
addRxPlugin(RxDBUpdatePlugin);
addRxPlugin(RxDBMigrationPlugin);
addRxPlugin(RxDBJsonDumpPlugin);
addRxPlugin(RxDBQueryBuilderPlugin);

export const RxDbContext = React.createContext<
  RxDatabase<DatabaseCollections> | undefined
>(undefined);

type RxDbProviderProps = PropsWithChildren<unknown>;

export const databaseCollections = {
  clinical_documents: {
    schema: ClinicalDocumentSchema,
    migrationStrategies: ClinicalDocumentMigrations,
  },
  connection_documents: {
    schema: ConnectionDocumentSchema,
    migrationStrategies: ConnectionDocumentMigrations,
  },
  user_documents: {
    schema: UserDocumentSchema,
    migrationStrategies: UserDocumentMigrations,
  },
  user_preferences: {
    schema: UserPreferencesDocumentSchema,
    migrationStrategies: UserPreferencesMigrations,
  },
  summary_page_preferences: {
    schema: SummaryPagePreferencesSchema,
    migrationStrategies: SummaryPagePreferencesMigrations,
  },
  vector_storage: {
    schema: VectorStorageDocumentSchema,
    migrationStrategies: VectorStorageDocumentMigrations,
  },
  uspstf_recommendation_documents: {
    schema: USPSTFRecommendationDocumentSchema,
  },
  notifications: {
    schema: NotificationSchema,
  },
  workflow_records: {
    schema: WorkflowRecordSchema,
  },
  clinical_timeline_comments: {
    schema: ClinicalTimelineCommentSchema,
  },
  instance_config: {
    schema: InstanceConfigDocumentSchema,
    migrationStrategies: {
      1: (oldDoc: Record<string, unknown>) => oldDoc,
      2: (oldDoc: Record<string, unknown>) => oldDoc,
      3: (oldDoc: Record<string, unknown>) => oldDoc,
    },
  },
};

/**
 * Checks that a file really is a backup from this app. Restoring one erases
 * everything first, so any other JSON has to be turned away before that: the
 * app's own FHIR export used to be accepted here and left an empty database.
 */
export function readJsonBackup(
  jsonString: string,
): RxDumpDatabaseAny<DatabaseCollections> {
  let data;
  try {
    data = JSON.parse(jsonString);
  } catch {
    throw Error('This file is not valid JSON. Nothing was changed.');
  }
  if (data?.resourceType) {
    throw Error(
      'This is a FHIR file, not a Mere backup, so it cannot be restored here. Nothing was changed.',
    );
  }
  const collections = data?.collections;
  const isBackup =
    Array.isArray(collections) &&
    collections.length > 0 &&
    collections.every(
      (collection) =>
        collection?.name in databaseCollections &&
        Array.isArray(collection.docs),
    );
  if (!isBackup) {
    throw Error('This file is not a Mere backup. Nothing was changed.');
  }
  return data;
}

type ImportResult = {
  error: Record<string, unknown>;
  success: Record<string, unknown>;
};

/** Erases every collection, then fills them from a backup. */
async function replaceDatabase(
  db: RxDatabase<DatabaseCollections>,
  data: RxDumpDatabaseAny<DatabaseCollections>,
): Promise<number> {
  await Promise.all(Object.values(db.collections).map((col) => col?.remove()));
  await db.addCollections<DatabaseCollections>(databaseCollections);
  const results = (await (db.importJSON(
    data,
  ) as unknown)) as Array<ImportResult>;
  const failed = results.flatMap((result) => Object.keys(result.error));
  if (failed.length > 0) {
    console.error('Errors with import:', results);
    throw Error(`${failed.length} documents were not able to be imported`);
  }
  return results.flatMap((result) => Object.keys(result.success)).length;
}

/**
 * Restores a JSON backup, replacing what is on this device. If anything goes
 * wrong part-way (a backup from a different version, a record that no longer
 * fits), what was here before is put back.
 */
export async function handleJSONDataImport(
  jsonString: string,
  db: RxDatabase<DatabaseCollections>,
): Promise<string> {
  const data = readJsonBackup(jsonString);
  const before = await db.exportJSON();
  let imported: number;
  try {
    imported = await replaceDatabase(db, data);
  } catch (e) {
    console.error(e);
    await replaceDatabase(
      db,
      before as unknown as RxDumpDatabaseAny<DatabaseCollections>,
    );
    throw Error(
      `The backup could not be restored, so your records were left as they were: ${
        (e as Error).message
      }`,
    );
  }
  // The other import door — a legacy JSON backup, and the demo's own seed —
  // logged nothing, so the audit log could sit at "No audit events yet"
  // directly after the database had been replaced. Written after the import,
  // since this path drops every collection (the audit entries with them)
  // before restoring.
  const summary = `${imported} document${imported === 1 ? '' : 's'}`;
  await recordAuditEvent(db, {
    action: 'record.import',
    actor: 'local-user',
    targetType: 'JSON backup',
    source: 'Replaced everything on this device',
    summary: `Imported ${summary} from a JSON backup`,
  });
  return `${imported} documents were successfully imported`;
}

async function initDemoRxDb() {
  const db = await createRxDatabase<DatabaseCollections>({
    name: 'mere_db',
    storage: getRxStorageMemory(),
    multiInstance: true,
    ignoreDuplicate: true,
  });
  await db.addCollections<DatabaseCollections>(databaseCollections);

  return db;
}

export async function initUnencrypedRxDb() {
  const db = await createRxDatabase<DatabaseCollections>({
    name: 'mere_db',
    storage: getRxStorageDexie(),
    multiInstance: true,
    ignoreDuplicate: true,
  });
  await db.addCollections<DatabaseCollections>(databaseCollections);

  return db;
}

export async function initEncryptedRxDb(password: string) {
  const cryptedStorageAdapter = new CryptedIndexedDBAdapter({
    secret: password,
  }) as LokiPersistenceAdapter;
  try {
    // RxDB adds a .db extension to the database name, lets check it first
    await (cryptedStorageAdapter as CryptedIndexedDBAdapter).loadDatabaseAsync(
      'mere_db.db',
    );
  } catch (e) {
    console.error(e);
    if (e instanceof DOMException) {
      throw Error(
        'There was an error decrypting your records with the provided password.',
      );
    } else if (e === null) {
      // This is a new database, so we need to create it. No throw
      console.log('Creating new database');
    }
  }

  // Password has been validated - create the db
  const db = await createRxDatabase<DatabaseCollections>({
    name: 'mere_db',
    storage: getRxStorageLoki({
      adapter: cryptedStorageAdapter as LokiPersistenceAdapter,
    }),
    multiInstance: true,
    ignoreDuplicate: true,
  });

  await db.addCollections<DatabaseCollections>(databaseCollections);

  return db;
}

export async function getInternalLokiStorage(
  db: RxDatabase<DatabaseCollections>,
) {
  try {
    const internalDb = ((await db.internalStore.internals) as any)
      ?.localState as Promise<any>;
    console.log(await db.internalStore.internals);
    return (await internalDb).databaseState.database as Loki;
  } catch (e) {
    throw Error(
      'There was an error with updating encrypted database. If you have multiple tabs of Mere open, please close the other ones and try again.',
    );
  }
}

export async function getStorageAdapter(db: RxDatabase<DatabaseCollections>) {
  const internalDb = await getInternalLokiStorage(db);
  return internalDb?.persistenceAdapter as LokiPersistenceAdapter;
}

async function loadDemoData(db: RxDatabase<DatabaseCollections>) {
  const { default: json } = await import('../../assets/demo');
  normalizeDumpSchemaHashes(
    json as unknown as RxDumpDatabaseAny<DatabaseCollections>,
    db,
  );
  const message = await handleJSONDataImport(JSON.stringify(json), db);
  return message;
}

function normalizeDumpSchemaHashes(
  data: RxDumpDatabaseAny<DatabaseCollections>,
  db: RxDatabase<DatabaseCollections>,
) {
  data.collections?.forEach((collection) => {
    const currentCollection = db.collections[
      collection.name as keyof DatabaseCollections
    ] as unknown as { schema?: { hash?: string } };
    if (currentCollection?.schema?.hash) {
      collection.schemaHash = currentCollection.schema.hash;
    }
  });
}

export function RxDbProvider(props: RxDbProviderProps) {
  const [db, setDb] = useState<RxDatabase<DatabaseCollections>>();
  const notifyDispatch = useNotificationDispatch();
  const [password, setPassword] = useState<string>('');
  const [initialized, setInitialized] = useState<
    'IDLE' | 'PROGRESS' | 'COMPLETE' | 'ERROR'
  >('IDLE');
  const [error, setError] = useState<string>('');
  const localConfig = useLocalConfig();

  const submitPassword = (password: string) => {
    setInitialized('PROGRESS');
    try {
      initEncryptedRxDb(password)
        .then((db) => {
          setDb(db);
          setInitialized('COMPLETE');
        })
        .catch((err) => {
          console.error(err);
          setInitialized('ERROR');
          setError(
            'There was an error decrypting your records with the provided password.',
          );
        });
    } catch (e) {
      console.error(e);
      setInitialized('ERROR');
      setError(
        'There was an error decrypting your records with the provided password.',
      );
      setPassword('');
    }
  };

  useEffect(() => {
    if (isDemoMode()) {
      // Demo instance (build-time IS_DEMO or the /demo route): load the demo
      // portfolio into an in-memory database so the real records are untouched.
      setInitialized('PROGRESS');
      initDemoRxDb().then((db) => {
        loadDemoData(db)
          .then(() => {
            notifyDispatch({
              type: 'set_notification',
              message: `Welcome to the Mere Medical demo! We have added some test data for you. Some features are disabled while in demo mode.`,
              variant: 'success',
            });
            setDb(db);
            setInitialized('COMPLETE');
          })
          .catch((error) => {
            // Keep the app usable with an empty in-memory database, but say
            // plainly that the demo records failed to load — a raw import
            // error alone reads like a broken app.
            console.error('Demo data import failed:', error);
            notifyDispatch({
              type: 'set_notification',
              message: `The demo records could not be loaded, so the demo starts empty: ${(error as Error).message}`,
              variant: 'error',
            });
            setDb(db);
            setInitialized('COMPLETE');
          });
      });
    } else if (localConfig.use_encrypted_database === false) {
      // If not demo and not encrypted, load unencrypted db
      setInitialized('PROGRESS');
      initUnencrypedRxDb()
        .then((db) => {
          setDb(db);
          setInitialized('COMPLETE');
        })
        .catch((err) => {
          console.error(err);
          setInitialized('ERROR');
          setError(
            'There was an error initializing the database. Please try again.',
          );
        });
    }
    // Encrypted db is not automatically loaded, handled in submitPassword
  }, [localConfig.use_encrypted_database, notifyDispatch]);

  return (
    <>
      {/* Transition added to avoid flash of white  */}
      <Transition
        show={initialized !== 'COMPLETE'}
        appear={true}
        enter="transition-opacity duration-150"
        enterFrom="opacity-0"
        enterTo="opacity-100"
        leave="transition-opacity ease-linear duration-75"
        leaveFrom="opacity-100"
        leaveTo="opacity-[.99]"
      >
        {localConfig.use_encrypted_database === true ? (
          <>
            {initialized === 'COMPLETE' ? (
              <AppLoadingSkeleton ready />
            ) : (
              <div className="bg-primary mobile-full-height flex flex-1 flex-col justify-center">
                <div className="sm:mx-auto sm:w-full sm:max-w-md">
                  <img
                    className="mx-auto h-10 w-auto"
                    src={logo}
                    alt="Mere Logo"
                  />
                </div>
                <div className="sm:max-w-[480px] mx-4 mt-10 sm:mx-auto sm:w-full">
                  <div className="rounded-md bg-white px-6 pb-10 pt-2 shadow-md sm:mx-4">
                    <h2 className="my-6 text-center text-xl font-semibold text-gray-800">
                      Enter your encryption password
                    </h2>
                    <form
                      className="space-y-6"
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitPassword(password);
                      }}
                    >
                      <div>
                        <label
                          htmlFor="password"
                          className="hidden text-sm font-medium leading-6 text-gray-900"
                        >
                          Password
                        </label>
                        <div className="">
                          <input
                            placeholder="Password"
                            id="password"
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              initialized === 'ERROR' && setInitialized('IDLE');
                            }}
                            className={`focus:ring-primary-600 block w-full rounded-md border-0 bg-gray-100 py-3 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-700 focus:ring-2 focus:ring-inset ${
                              password === '' ? 'italic' : ''
                            }`}
                          />
                        </div>
                      </div>
                      <div>
                        <button
                          type="submit"
                          className="bg-primary-700 hover:bg-primary-500 focus-visible:outline-primary-600 flex w-full justify-center rounded-md px-3 py-3 text-sm font-semibold leading-6 text-white shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                        >
                          Unlock
                        </button>
                      </div>
                      {/* error message */}
                      {initialized === 'ERROR' && (
                        <div className="text-center text-red-500">{error}</div>
                      )}
                    </form>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <AppLoadingSkeleton ready={initialized === 'COMPLETE'} />
        )}
      </Transition>
      {db && (
        <RxDbContext.Provider value={db}>{props.children}</RxDbContext.Provider>
      )}
    </>
  );
}

export function useRxDb() {
  const context = useContext(RxDbContext);
  if (context === undefined) {
    throw new Error('useRxDb must be used within a RxDbProvider');
  }
  return context;
}
