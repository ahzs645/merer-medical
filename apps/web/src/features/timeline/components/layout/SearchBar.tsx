import React, { useMemo } from 'react';
import { QueryStatus } from '../../TimelineTab';
import { useLocalConfig } from '../../../../app/providers/LocalConfigProvider';
import { useVectorSyncStatus } from '../../../vectors/providers/VectorGeneratorSyncInitializer';
import { TimelineRecordTypeFilter } from '../../types';
import { StylizedSelect } from '../../../../shared/components/StylizedSelect';
import { useInterfaceLanguage } from '../../../../app/providers/InterfaceLanguageProvider';

const recordTypeOptions: {
  value: TimelineRecordTypeFilter;
  label: string;
}[] = [
  { value: 'all', label: 'All records' },
  { value: 'encounter', label: 'Encounters' },
  // The filter is by resource type, so it holds vitals and exam findings too.
  { value: 'observation', label: 'Labs & observations' },
  { value: 'diagnosticreport', label: 'Reports' },
  { value: 'documentreference', label: 'Documents' },
  { value: 'condition', label: 'Conditions' },
  { value: 'procedure', label: 'Procedures' },
  { value: 'medication', label: 'Medications' },
  { value: 'medicationrequest', label: 'Medication requests' },
  { value: 'immunization', label: 'Immunizations' },
  { value: 'allergyintolerance', label: 'Allergies' },
  { value: 'appointment', label: 'Appointments' },
  { value: 'careplan', label: 'Care plans' },
  { value: 'careteam', label: 'Care teams' },
  { value: 'familymemberhistory', label: 'Family history' },
  { value: 'goal', label: 'Goals' },
  { value: 'coverage', label: 'Coverage' },
  { value: 'consent', label: 'Consents' },
  { value: 'specimen', label: 'Specimens' },
  { value: 'medicationorder', label: 'Medication orders' },
];

function LoadingSpinner({ tailwindColor }: { tailwindColor?: string }) {
  return (
    <div className="absolute inset-y-0 end-0 flex items-center pe-3">
      <svg
        className={`animate-spin h-5 w-5 ${tailwindColor ? tailwindColor : 'text-gray-500'}`}
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        ></circle>
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 0116 0H4z"
        ></path>
      </svg>
    </div>
  );
}

export function SearchBar({
  query,
  setQuery,
  status,
  typeFilter,
  setTypeFilter,
}: {
  query: string;
  setQuery: (s: string) => void;
  status: QueryStatus;
  typeFilter: TimelineRecordTypeFilter;
  setTypeFilter: (filter: TimelineRecordTypeFilter) => void;
}) {
  const { experimental__use_openai_rag } = useLocalConfig();
  const { t } = useInterfaceLanguage();
  const vectorSyncStatus = useVectorSyncStatus();
  const isVectorSearchEnabled =
    experimental__use_openai_rag && vectorSyncStatus === 'COMPLETE';

  // Through `t()` rather than as bare literals: the runtime DOM pass does
  // translate a `placeholder`, but only against a dictionary entry, and the
  // coverage spec only scans files that call `t()` — so a literal here was
  // invisible to both. The Timeline's search box was the one control on an
  // Arabic phone still labelled in English.
  const placeholder = useMemo(() => {
    if (experimental__use_openai_rag && vectorSyncStatus === 'IN_PROGRESS') {
      return t('Search your records (AI search preparing...)');
    }
    return isVectorSearchEnabled
      ? t('✨ Search your records with AI')
      : t('Search records');
  }, [
    experimental__use_openai_rag,
    vectorSyncStatus,
    isVectorSearchEnabled,
    t,
  ]);

  return (
    <div className="mb-3 mt-3 flex w-full gap-2 sm:mt-6">
      <div className="relative flex min-w-0 flex-1 items-center">
        <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
          <svg
            aria-hidden="true"
            className="h-5 w-5 text-gray-800 dark:text-gray-700"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            ></path>
          </svg>
        </div>
        {isVectorSearchEnabled ? (
          <div className="w-full bg-gradient-to-br from-indigo-400 via-purple-300 to-primary-600 p-[3px] background-animate rounded-md">
            <input
              type="text"
              name="search"
              id="search"
              // Named, not just placeheld: the placeholder is gone the moment
              // you type, and this is the field that searches your records.
              aria-label={placeholder}
              placeholder={placeholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`border-transparent border-0 focus:border-transparent focus:ring-0 outline-none transition-colors block h-10 w-full rounded-md ps-10 pe-10 shadow-sm sm:text-sm`}
            />
            {status === QueryStatus.LOADING && (
              <LoadingSpinner tailwindColor="text-indigo-400" />
            )}
          </div>
        ) : (
          <div className="w-full">
            <input
              type="text"
              name="search"
              id="search"
              // Named, not just placeheld: the placeholder is gone the moment
              // you type, and this is the field that searches your records.
              aria-label={placeholder}
              placeholder={placeholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`focus:border-primary-500 focus:ring-primary-500 transition-colors block h-10 w-full rounded-md border-gray-300 ps-10 pe-10 shadow-sm sm:text-sm`}
            />
            {status === QueryStatus.LOADING && <LoadingSpinner />}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <label className="sr-only" htmlFor="timeline-type-filter">
          Filter timeline records
        </label>
        <StylizedSelect
          id="timeline-type-filter"
          value={typeFilter}
          onChange={(value) => setTypeFilter(value as TimelineRecordTypeFilter)}
          className="w-36 sm:w-56"
          buttonClassName="h-10"
          options={recordTypeOptions}
        />
        {typeFilter !== 'all' ? (
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className="hidden min-h-9 rounded-md border border-gray-300 px-3 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 sm:block"
          >
            {t('Clear')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
