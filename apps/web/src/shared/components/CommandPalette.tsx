import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Dialog, Transition } from '@headlessui/react';
import {
  BeakerIcon,
  ChartBarIcon,
  ClockIcon,
  Cog6ToothIcon,
  DocumentArrowDownIcon,
  DocumentIcon,
  DocumentPlusIcon,
  DocumentTextIcon,
  EyeIcon,
  FaceSmileIcon,
  MagnifyingGlassIcon,
  NewspaperIcon,
  PlusCircleIcon,
  QueueListIcon,
  ShareIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { Routes as AppRoutes } from '../../Routes';
import { UTILITY_TOOLS } from '../../features/utilities/utilityTools';
import { ALL_RECORD_CATEGORIES } from '../../features/records/recordCategories';
import { resourceTypeLabel } from '../utils/resourceTypeLabels';
import { useRecordSearch, type RecordSearchHit } from './useRecordSearch';
import { useCloseOnBack } from '../hooks/useCloseOnBack';
import { OverlayTransitionChild } from './OverlayTransitionChild';

type CommandPaletteItem = {
  title: string;
  description: string;
  route: string;
  keywords: string[];
  icon: ComponentType<{ className?: string }>;
};

const COMMAND_ITEMS: CommandPaletteItem[] = [
  {
    title: 'Timeline',
    description: 'Review records by date',
    route: AppRoutes.Timeline,
    keywords: ['feed', 'history', 'recent', 'today', 'for you', 'activity'],
    icon: NewspaperIcon,
  },
  {
    title: 'Summary',
    description: 'Current health snapshot',
    route: AppRoutes.Summary,
    keywords: ['overview', 'health summary', 'conditions'],
    icon: QueueListIcon,
  },
  {
    title: 'Labs',
    description: 'Results, ranges, and trends',
    route: AppRoutes.Labs,
    keywords: [
      'test results',
      'blood work',
      'bloodwork',
      'pathology',
      'reference range',
      'loinc',
      'glucose',
      'cbc',
    ],
    icon: BeakerIcon,
  },
  {
    title: 'Documents',
    description: 'Letters, referrals, consents, and attachments',
    route: AppRoutes.Documents,
    keywords: [
      'document center',
      'letters',
      'forms',
      'pdf',
      'referrals',
      'consent',
      'visit records',
    ],
    icon: DocumentTextIcon,
  },
  {
    title: 'Imaging',
    description: 'Imaging reports and studies',
    route: AppRoutes.Imaging,
    keywords: ['x-ray', 'xray', 'scan', 'mri', 'ct', 'ultrasound'],
    icon: DocumentIcon,
  },
  {
    title: 'Medications',
    description: 'Medication records and prescriptions',
    route: AppRoutes.Medications,
    keywords: ['medicine', 'meds', 'pills', 'prescriptions', 'rx', 'pharmacy'],
    icon: DocumentTextIcon,
  },
  {
    title: 'Conditions',
    description: 'Diagnoses, grouped or in detail',
    route: AppRoutes.Conditions,
    // "Problems" was this page's old name and is still the word most portals
    // print, so it stays searchable.
    keywords: [
      'problems',
      'problem list',
      'diagnoses',
      'health issues',
      'my conditions',
    ],
    icon: DocumentTextIcon,
  },
  {
    title: 'Care plans',
    description: 'Plans, goals, and care journeys',
    route: AppRoutes.CarePlans,
    keywords: ['care journey', 'goals', 'plan of care', 'tasks'],
    icon: ChartBarIcon,
  },
  {
    title: 'Trackers',
    description: 'Vitals and self-tracked measurements',
    route: AppRoutes.Trackers,
    keywords: ['vitals', 'blood pressure', 'weight', 'measurements'],
    icon: ChartBarIcon,
  },
  {
    title: 'Sharing',
    description: 'Export, emergency profile, and share grants',
    route: AppRoutes.Sharing,
    keywords: [
      'share my record',
      'download',
      'export',
      'proxy',
      'family access',
      'emergency',
      'vdt',
    ],
    icon: ShareIcon,
  },
  {
    title: 'Visit prep',
    description: 'Prepare for visits and review next steps',
    route: AppRoutes.VisitPrep,
    keywords: ['appointments', 'visits', 'to do', 'questionnaires', 'orders'],
    icon: DocumentArrowDownIcon,
  },
  {
    title: 'Audit log',
    description: 'Review access and provenance activity',
    route: AppRoutes.AuditLog,
    keywords: ['who accessed', 'access log', 'audit trail', 'provenance'],
    icon: ClockIcon,
  },
  {
    title: 'Dental',
    description: 'Dental records',
    route: AppRoutes.Dental,
    keywords: ['teeth', 'odontogram'],
    icon: FaceSmileIcon,
  },
  {
    title: 'Optometry',
    description: 'Eye care records',
    route: AppRoutes.Optometry,
    keywords: ['eye', 'vision', 'glasses', 'prescription'],
    icon: EyeIcon,
  },
  {
    title: 'Add record',
    description: 'Enter or upload a record manually',
    route: AppRoutes.AddRecord,
    keywords: ['upload', 'manual entry', 'new record', 'add lab'],
    icon: DocumentPlusIcon,
  },
  {
    title: 'Sources',
    description: 'Connect or import health sources',
    route: AppRoutes.AddConnection,
    keywords: [
      'sync',
      'mychart',
      'epic',
      'cerner',
      'healow',
      'connect',
      'connections',
      'import',
      'sources',
    ],
    icon: PlusCircleIcon,
  },
  {
    title: 'Settings',
    description: 'Preferences, backups, and local security',
    route: AppRoutes.Settings,
    keywords: ['account', 'backup', 'import', 'password', 'security'],
    icon: Cog6ToothIcon,
  },
];

// Every record category not already curated above, so the long-tail
// (Vitals, Allergies, Immunizations, Visits, Referrals, Procedures, Goals,
// Histories, Insurance, Providers, All results, …) is searchable too. Derived
// from the same category config the hub/side nav use, so it stays in sync.
const UTILITY_KEYWORDS: Record<string, string[]> = {
  [AppRoutes.WalletCard]: ['emergency card', 'blood type', 'allergies', 'ice'],
  [AppRoutes.HealthMaintenance]: [
    'screening',
    'vaccines due',
    'overdue',
    'reminders',
    'checkup',
  ],
  [AppRoutes.GrowthCharts]: ['percentile', 'height', 'child', 'bmi'],
  [AppRoutes.RecordExport]: ['download', 'fhir', 'backup', 'copy'],
};
const curatedRoutes = new Set(COMMAND_ITEMS.map((item) => item.route));
const ALL_COMMAND_ITEMS: CommandPaletteItem[] = [
  ...COMMAND_ITEMS,
  ...ALL_RECORD_CATEGORIES.filter(
    (category) => !curatedRoutes.has(category.to),
  ).map((category) => ({
    title: category.label,
    description: 'Records',
    route: category.to,
    keywords: [],
    icon: category.icon,
  })),
  // The remaining tools, from the list the Utilities page uses: Wallet card,
  // Health maintenance, Growth charts and Export could not be found here.
  ...UTILITY_TOOLS.filter((tool) => !curatedRoutes.has(tool.to)).map(
    (tool) => ({
      title: tool.label,
      description: tool.description,
      route: tool.to,
      keywords: UTILITY_KEYWORDS[tool.to] ?? [],
      icon: tool.icon,
    }),
  ),
  // Specialty sub-pages (Dental → Chart & teeth, Optometry → Exams, …), so
  // deep workspace destinations are searchable too. Overview pages are skipped
  // because the category entry above already points at the same route.
  ...ALL_RECORD_CATEGORIES.flatMap((category) =>
    (category.children ?? [])
      .filter((child) => child.to !== category.to)
      .map((child) => ({
        title: `${category.label} — ${child.label}`,
        description: 'Records',
        route: child.to,
        keywords: [child.label, category.label],
        icon: child.icon,
      })),
  ),
];

export function CommandPalette({
  open: controlledOpen,
  onOpenChange,
}: {
  /** Optional controlled open state, so a separate trigger (e.g. the mobile
   * "More" sheet) can open the same single palette instance. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  const { t } = useInterfaceLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const {
    hits: recordHits,
    searching: searchingRecords,
    error: searchError,
  } = useRecordSearch(query);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
      // Escape-to-close is handled by the Headless UI Dialog below.
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery('');
  }, [open]);

  const results = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return ALL_COMMAND_ITEMS;

    return ALL_COMMAND_ITEMS.map((item) => {
      const haystack = [
        item.title,
        item.description,
        item.route,
        ...item.keywords,
      ]
        .join(' ')
        .toLowerCase();
      const startsWithTitle = item.title
        .toLowerCase()
        .startsWith(normalizedQuery);
      const keywordHit = item.keywords.some((keyword) =>
        keyword.toLowerCase().includes(normalizedQuery),
      );
      const score = startsWithTitle
        ? 3
        : keywordHit
          ? 2
          : haystack.includes(normalizedQuery)
            ? 1
            : 0;
      return { item, score };
    })
      .filter(({ score }) => score > 0)
      .sort(
        (a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title),
      )
      .map(({ item }) => item);
  }, [query]);

  const closeForNavigation = useCloseOnBack(open, () => setOpen(false));

  // `replace`: while the palette is open, the current history entry is the
  // one `useCloseOnBack` pushed for it, and `closeForNavigation` leaves it for
  // the navigation to take over. Replacing that entry leaves history as
  // [page, destination]; pushing would leave a copy of the page between them,
  // and Back from the destination would appear to do nothing.
  function runCommand(item: CommandPaletteItem) {
    closeForNavigation();
    setOpen(false);
    navigate(item.route, { replace: true });
  }

  function openRecord(hit: RecordSearchHit) {
    closeForNavigation();
    setOpen(false);
    navigate(hit.path, { replace: true });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-1 my-1 flex h-10 min-h-9 w-9 min-w-9 items-center justify-center rounded-md border border-primary-700 bg-primary-900/30 text-primary-100 hover:bg-primary-700"
        aria-expanded={open}
        aria-label={t('Search')}
        title={t('Search')}
      >
        <MagnifyingGlassIcon className="h-5 w-5" />
      </button>

      <Transition show={open} as={Fragment}>
        <Dialog
          as="div"
          className="relative z-dialog"
          onClose={() => setOpen(false)}
          initialFocus={inputRef}
        >
          <OverlayTransitionChild
            as={Fragment}
            enter="ease-out duration-200"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-150"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-gray-950/40" aria-hidden="true" />
          </OverlayTransitionChild>

          <div className="fixed inset-0 z-10 overflow-y-auto p-3 sm:p-6">
            <OverlayTransitionChild
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="mx-auto flex max-h-[calc(100dvh-1.5rem)] max-w-2xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl ring-1 ring-gray-200 sm:mt-16 sm:max-h-[calc(100dvh-7rem)]">
                <Dialog.Title className="sr-only">{t('Search')}</Dialog.Title>
                <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3">
                  <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-gray-400" />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    // Enter runs the first result and the down arrow steps into
                    // the list, as a search box that answers as you type is
                    // expected to. Before, Enter did nothing: the only way to a
                    // result from the keyboard was Tab, past the close button.
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && query.trim()) {
                        event.preventDefault();
                        // Record matches take precedence once their search has
                        // settled; a quick Return must not open a page instead.
                        if (searchingRecords) return;
                        if (recordHits[0]) openRecord(recordHits[0]);
                        else if (results[0]) runCommand(results[0]);
                      } else if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        resultsRef.current
                          ?.querySelector<HTMLButtonElement>('button')
                          ?.focus();
                      }
                    }}
                    placeholder={t('Search records, pages, and actions')}
                    aria-label={t('Search records, pages, and actions')}
                    className="min-w-0 flex-1 border-0 p-0 text-base text-gray-900 placeholder:text-gray-400 focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                    aria-label={t('Close search')}
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>
                <div
                  ref={resultsRef}
                  className="min-h-0 flex-1 overflow-y-auto p-2 sm:max-h-[60vh]"
                >
                  {/* A result opens its existing detail view, or its exact
                      timeline card. Page shortcuts remain separate below. */}
                  {searchError && (
                    <p role="alert" className="px-3 py-2 text-sm text-red-700">
                      {t('Unable to search records. Try again.')}
                    </p>
                  )}
                  {recordHits.length > 0 ? (
                    <>
                      <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                        {t('Your records')}
                      </p>
                      {recordHits.map((hit) => (
                        <button
                          key={hit.id}
                          type="button"
                          onClick={() => openRecord(hit)}
                          className="flex w-full items-start gap-3 rounded-md px-3 py-3 text-start hover:bg-primary-50"
                        >
                          <DocumentTextIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" />
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-gray-900">
                              {hit.name}
                            </span>
                            <span className="mt-0.5 block text-sm text-gray-600">
                              {resourceTypeLabel(hit.resourceType, 1)} ·{' '}
                              {hit.dateLabel}
                            </span>
                          </span>
                        </button>
                      ))}
                      {results.length > 0 ? (
                        <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                          {t('Pages and actions')}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                  {results.length > 0 ? (
                    results.map((item) => {
                      const Icon = item.icon;
                      const active = location.pathname === item.route;
                      return (
                        <button
                          key={item.route}
                          type="button"
                          onClick={() => runCommand(item)}
                          className="flex w-full items-start gap-3 rounded-md px-3 py-3 text-start hover:bg-primary-50"
                        >
                          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="font-semibold text-gray-900">
                                {t(item.title)}
                              </span>
                              {active ? (
                                <span className="rounded bg-primary-100 px-1.5 py-0.5 text-xs font-medium text-primary-700">
                                  {t('Current')}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block text-sm text-gray-600">
                              {t(item.description)}
                            </span>
                          </span>
                        </button>
                      );
                    })
                  ) : recordHits.length === 0 && !searchError ? (
                    <div className="px-4 py-8 text-center text-sm text-gray-600">
                      {searchingRecords
                        ? t('Searching…')
                        : t('No matching records, pages, or actions')}
                    </div>
                  ) : null}
                </div>
              </Dialog.Panel>
            </OverlayTransitionChild>
          </div>
        </Dialog>
      </Transition>
    </>
  );
}
