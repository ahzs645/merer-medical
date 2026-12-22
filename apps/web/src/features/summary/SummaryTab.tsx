import { useRxDb } from '../../app/providers/RxDbProvider';
import { useRecordChangeTick } from '../../shared/utils/recordChangeSignal';
import { isAllergyNegationRecord } from '../../shared/utils/allergyNegation';
import { DatabaseCollections } from '../../app/providers/DatabaseCollections';
import { GenericBanner } from '../../shared/components/GenericBanner';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import {
  AllergyIntolerance,
  BundleEntry,
  CarePlan,
  Condition,
  DiagnosticReport,
  FhirResource,
  Immunization,
  MedicationStatement,
  Observation,
} from 'fhir/r2';
import { RxDatabase, RxDocument } from 'rxdb';
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { MedicationsListCard } from './components/MedicationsListCard';
import { SkeletonListCard } from './components/SkeletonListCard';
import { ConditionsListCard } from './components/ConditionsListCard';
import { ImmunizationListCard } from './components/ImmunizationListCard';
import { CarePlanListCard } from './components/CarePlanListCard';
import { AllergyIntoleranceListCard } from './components/AllergyIntoleranceListCard';
import { EmptyRecordsPlaceholder } from '../../shared/components/EmptyRecordsPlaceholder';
import { AppPage } from '../../shared/components/AppPage';
import { useUser } from '../../app/providers/UserProvider';
import { BookmarkedListCard } from './components/BookmarkedListCard';
import { TrackersSummaryCard } from './components/TrackersSummaryCard';
import React from 'react';
import {
  SummaryPagePreferences,
  SummaryPagePreferencesCard,
} from '../../models/summary-page-preferences/SummaryPagePreferences.type';
import { ExclamationCircleIcon } from '@heroicons/react/24/outline';
import { PencilSquareIcon } from '@heroicons/react/24/outline';
import { Modal } from '../../shared/components/Modal';
import { ModalHeader } from '../../shared/components/ModalHeader';
import {
  DragDropContext,
  Draggable,
  Droppable,
  OnDragEndResponder,
} from 'react-beautiful-dnd';
import { EyeIcon } from '@heroicons/react/24/outline';
import { EyeSlashIcon } from '@heroicons/react/24/outline';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { ResultsDigestCard } from '../results/ResultsDigestCard';

/**
 * Undated records last, but there. The queries used to drop them, so an
 * allergy or medication a portal sent without a date never reached Summary.
 */
function newestFirst(
  list: RxDocument<ClinicalDocument<BundleEntry<FhirResource>>>[],
) {
  const date = (doc: (typeof list)[number]) => doc.get('metadata.date') || '';
  return [...list].sort((a, b) => date(b).localeCompare(date(a)));
}

export function fetchMedications(
  db: RxDatabase<DatabaseCollections>,
  user_id: string,
) {
  return db.clinical_documents
    .find({
      selector: {
        user_id: user_id,
        'data_record.resource_type': {
          $in: ['medicationstatement', 'medicationrequest'],
        },
      },
    })
    .exec()
    .then((list) => {
      const lst = list as unknown as RxDocument<
        ClinicalDocument<BundleEntry<FhirResource>>
      >[];
      return newestFirst(lst);
    });
}

function fetchCarePlan(db: RxDatabase<DatabaseCollections>, user_id: string) {
  return db.clinical_documents
    .find({
      selector: {
        user_id: user_id,
        'data_record.resource_type': 'careplan',
      },
    })
    .exec()
    .then((list) => {
      const lst = list as unknown as RxDocument<
        ClinicalDocument<BundleEntry<FhirResource>>
      >[];
      return lst;
    });
}

function fetchConditions(db: RxDatabase<DatabaseCollections>, user_id: string) {
  return db.clinical_documents
    .find({
      selector: {
        user_id: user_id,
        'data_record.resource_type': 'condition',
      },
    })
    .exec()
    .then((list) => {
      const lst = list as unknown as RxDocument<
        ClinicalDocument<BundleEntry<FhirResource>>
      >[];

      return newestFirst(lst);
    });
}

function fetchImmunizations(
  db: RxDatabase<DatabaseCollections>,
  user_id: string,
) {
  return db.clinical_documents
    .find({
      selector: {
        user_id: user_id,
        'data_record.resource_type': 'immunization',
      },
    })
    .exec()
    .then((list) => {
      const lst = list as unknown as RxDocument<
        ClinicalDocument<BundleEntry<FhirResource>>
      >[];

      return newestFirst(lst);
    });
}

export function fetchAllergy(
  db: RxDatabase<DatabaseCollections>,
  user_id: string,
) {
  return db.clinical_documents
    .find({
      selector: {
        user_id: user_id,
        'data_record.resource_type': 'allergyintolerance',
      },
    })
    .exec()
    .then((list) => {
      const lst = list as unknown as RxDocument<
        ClinicalDocument<BundleEntry<FhirResource>>
      >[];

      // "No known allergy" / "not asked" arrive as ordinary
      // AllergyIntolerance resources. The Allergies page and the nav both
      // keep them out of the allergen count; counting them here is what made
      // this card say "24 records" where the nav accounted for 19.
      return newestFirst(
        lst.filter(
          (doc) =>
            !isAllergyNegationRecord(
              doc.get('data_record.raw')?.resource,
              doc.get('metadata.display_name'),
            ),
        ),
      );
    });
}

async function fetchSummaryPagePreferences(
  db: RxDatabase<DatabaseCollections>,
  user_id: string,
) {
  return db.summary_page_preferences
    .findOne({
      selector: {
        user_id: user_id,
      },
    })
    .exec();
}

async function fetchPinned(
  db: RxDatabase<DatabaseCollections>,
  user_id: string,
) {
  const preferences = await db.summary_page_preferences
    .findOne({
      selector: {
        user_id: user_id,
      },
    })
    .exec();

  // Only what was bookmarked. Every typed observation was added here too, so
  // "Bookmarked Labs" listed blood pressures nobody had bookmarked.
  const pinnedDocs = await db.clinical_documents.findByIds(
    preferences?.pinned_labs || [],
  );
  return [...pinnedDocs.values()] as unknown as RxDocument<
    ClinicalDocument<BundleEntry<FhirResource>>
  >[];
}

enum ActionTypes {
  IDLE,
  PENDING,
  COMPLETED,
  ERROR,
  UPDATE_CARD_ORDER,
  UPDATE_CARD,
}

type SummaryState = {
  status: ActionTypes;
  error?: string;
  meds: ClinicalDocument<BundleEntry<MedicationStatement>>[];
  cond: ClinicalDocument<BundleEntry<Condition>>[];
  imm: ClinicalDocument<BundleEntry<Immunization>>[];
  careplan: ClinicalDocument<BundleEntry<CarePlan>>[];
  allergy: ClinicalDocument<BundleEntry<AllergyIntolerance>>[];
  pinned: ClinicalDocument<BundleEntry<DiagnosticReport | Observation>>[];
  cards: SummaryPagePreferences['cards']; // Use only the cards property
  initialized: boolean;
};

type SummaryActions =
  | { type: ActionTypes.IDLE }
  | { type: ActionTypes.PENDING }
  | { type: ActionTypes.ERROR; message: string }
  | {
      type: ActionTypes.COMPLETED;
      data: {
        meds: ClinicalDocument<BundleEntry<MedicationStatement>>[];
        cond: ClinicalDocument<BundleEntry<Condition>>[];
        imm: ClinicalDocument<BundleEntry<Immunization>>[];
        careplan: ClinicalDocument<BundleEntry<CarePlan>>[];
        allergy: ClinicalDocument<BundleEntry<AllergyIntolerance>>[];
        pinned: ClinicalDocument<BundleEntry<DiagnosticReport | Observation>>[];
        cards: SummaryPagePreferences['cards']; // Use only the cards property
      };
    }
  | {
      type: ActionTypes.UPDATE_CARD_ORDER;
      data: SummaryPagePreferences['cards'];
    }
  | { type: ActionTypes.UPDATE_CARD; data: SummaryPagePreferencesCard };

function summaryReducer(state: SummaryState, action: SummaryActions) {
  switch (action.type) {
    case ActionTypes.IDLE: {
      return {
        ...state,
        status: ActionTypes.IDLE,
      };
    }
    case ActionTypes.PENDING: {
      return {
        ...state,
        status: ActionTypes.PENDING,
        error: undefined,
      };
    }
    case ActionTypes.ERROR: {
      return {
        ...state,
        status: ActionTypes.ERROR,
        error: action.message,
      };
    }
    case ActionTypes.COMPLETED: {
      return {
        ...state,
        meds: action.data.meds,
        imm: action.data.imm,
        cond: action.data.cond,
        careplan: action.data.careplan,
        allergy: action.data.allergy,
        pinned: action.data.pinned,
        cards: action.data.cards, // Use only the cards property
        status: ActionTypes.COMPLETED,
        initialized: true,
      };
    }
    case ActionTypes.UPDATE_CARD_ORDER: {
      return {
        ...state,
        cards: action.data,
      };
    }
    case ActionTypes.UPDATE_CARD: {
      const newCards = state.cards!.map((card) => {
        if (card.type === action.data.type) {
          return action.data;
        }
        return card;
      });
      return {
        ...state,
        cards: newCards,
      };
    }
  }
}

const CardTypeToDisplayMap: Record<SummaryPagePreferencesCard['type'], string> =
  {
    pinned: 'Bookmarked Items',
    medications: 'Medications',
    conditions: 'Conditions',
    immunizations: 'Immunizations',
    careplans: 'Care Plans',
    allergies: 'Allergies and Intolerances',
  };

// Allergies and medications first: they are what someone else needs in an
// emergency, and what every new prescription is checked against.
export const DEFAULT_CARD_ORDER: SummaryPagePreferences['cards'] = [
  {
    type: 'allergies',
    order: 1,
    is_visible: true,
  },
  {
    type: 'medications',
    order: 2,
    is_visible: true,
  },
  {
    type: 'pinned',
    order: 3,
    is_visible: true,
  },
  {
    type: 'conditions',
    order: 4,
    is_visible: true,
  },
  {
    type: 'immunizations',
    order: 5,
    is_visible: true,
  },
  {
    type: 'careplans',
    order: 6,
    is_visible: true,
  },
];

// Hook to fetch data for summary page
function useSummaryData(): [SummaryState, React.Dispatch<SummaryActions>] {
  const db = useRxDb(),
    user = useUser();
  // Summary reads its five collections once, when the reducer is IDLE. Records
  // arriving from a sync or an import never moved it off COMPLETED, so the
  // page kept showing the counts it booted with.
  const recordChangeTick = useRecordChangeTick();
  const [data, reducer] = useReducer(summaryReducer, {
    status: ActionTypes.IDLE,
    meds: [],
    cond: [],
    imm: [],
    careplan: [],
    allergy: [],
    pinned: [],
    cards: DEFAULT_CARD_ORDER, // Initialize cards with DEFAULT_CARD_ORDER
    initialized: false,
  });

  // Drop back to IDLE when records change, which re-runs the fetch below.
  const seenTick = useRef(recordChangeTick);
  useEffect(() => {
    if (seenTick.current === recordChangeTick) return;
    seenTick.current = recordChangeTick;
    reducer({ type: ActionTypes.IDLE });
  }, [recordChangeTick]);

  useEffect(() => {
    if (data.status === ActionTypes.IDLE) {
      reducer({ type: ActionTypes.PENDING });
      Promise.all([
        fetchMedications(db, user.id).then((data) =>
          data.map(
            (item) =>
              item.toMutableJSON() as ClinicalDocument<
                BundleEntry<MedicationStatement>
              >,
          ),
        ),
        fetchConditions(db, user.id).then((data) =>
          data.map(
            (item) =>
              item.toMutableJSON() as ClinicalDocument<BundleEntry<Condition>>,
          ),
        ),
        fetchImmunizations(db, user.id).then((data) =>
          data.map(
            (item) =>
              item.toMutableJSON() as ClinicalDocument<
                BundleEntry<Immunization>
              >,
          ),
        ),
        fetchCarePlan(db, user.id).then((data) =>
          data.map(
            (item) =>
              item.toMutableJSON() as ClinicalDocument<BundleEntry<CarePlan>>,
          ),
        ),
        fetchAllergy(db, user.id).then((data) =>
          data.map(
            (item) =>
              item.toMutableJSON() as ClinicalDocument<
                BundleEntry<AllergyIntolerance>
              >,
          ),
        ),
        fetchPinned(db, user.id).then((data) =>
          data.map(
            (item) =>
              item.toMutableJSON() as ClinicalDocument<
                BundleEntry<DiagnosticReport | Observation>
              >,
          ),
        ),
        fetchSummaryPagePreferences(db, user.id).then((preferences) => {
          return preferences?.toMutableJSON().cards || DEFAULT_CARD_ORDER;
        }),
      ])
        .then(([meds, cond, imm, careplan, allergy, pinned, cards]) => {
          reducer({
            type: ActionTypes.COMPLETED,
            data: {
              meds,
              cond,
              imm,
              careplan,
              allergy,
              pinned,
              cards,
            },
          });
        })
        .catch((err) => {
          console.error(err);
          reducer({
            type: ActionTypes.ERROR,
            message: err instanceof Error ? err.message : String(err),
          });
        });
    }
  }, [data.status, db, user.id]);

  return [data, reducer];
}

function SummaryTab() {
  const { t } = useInterfaceLanguage();
  const [
    {
      meds,
      cond,
      imm,
      careplan,
      allergy,
      pinned,
      cards,
      initialized,
      status,
      error,
    },
    reducer,
  ] = useSummaryData();
  const [showEditModal, setShowEditModal] = useState(false);
  // const { experimental__use_openai_rag } = useLocalConfig(); // Not needed with USPSTF disabled
  // Sort cards based on the order specified in the cards state
  const sortedCards: SummaryPagePreferencesCard[] = useMemo(
    () => cards!.sort((a, b) => a.order - b.order),
    [cards],
  );
  const onDragEnd: OnDragEndResponder = useCallback(
    (result) => {
      // the only one that is required
      if (!result.destination) return;
      const items = Array.from(sortedCards);
      const [reorderedItem] = items.splice(result.source.index, 1);
      items.splice(result.destination.index, 0, reorderedItem);
      //rewrite order property for each item in new order
      const newOrder: SummaryPagePreferencesCard[] = items.map(
        (item, index) => {
          item.order = index;
          return item;
        },
      );
      reducer({
        type: ActionTypes.UPDATE_CARD_ORDER,
        data: newOrder,
      });
    },
    [reducer, sortedCards],
  );

  if (status === ActionTypes.ERROR) {
    return (
      <AppPage banner={<GenericBanner text={t('Summary')} />}>
        <div className="mx-auto max-w-4xl px-4 py-14 text-center lg:px-8">
          <ExclamationCircleIcon className="mx-auto h-8 w-8 text-gray-700" />
          <p className="mt-4 font-semibold text-gray-900">
            {t('Unable to load your summary')}
          </p>
          {error && <p className="mt-2 text-sm text-gray-800">{error}</p>}
          <button
            type="button"
            className="bg-primary hover:bg-primary-600 active:bg-primary-700 mt-6 rounded-lg px-6 py-3 font-bold text-white duration-75 active:scale-[98%]"
            onClick={() => reducer({ type: ActionTypes.IDLE })}
          >
            {t('Try again')}
          </button>
        </div>
      </AppPage>
    );
  }

  if (!initialized) {
    return (
      <AppPage banner={<GenericBanner text={t('Summary')} />}>
        <div
          className={
            'mx-auto flex max-w-4xl flex-col gap-x-4 px-4 pb-20 pt-2 lg:px-8' +
            'sm:mx-0 sm:grid sm:grid-cols-6 sm:pb-6'
          }
        >
          <div className="col-span-6 sm:col-span-3">
            <SkeletonListCard />
          </div>
          <div className="col-span-6 sm:col-span-3">
            <SkeletonListCard />
          </div>
          <div className="col-span-6 sm:col-span-3">
            <SkeletonListCard />
          </div>
          <div className="col-span-6 sm:col-span-3">
            <SkeletonListCard />
          </div>
        </div>
      </AppPage>
    );
  }

  if (
    meds.length === 0 &&
    cond.length === 0 &&
    imm.length === 0 &&
    careplan.length === 0 &&
    allergy.length === 0 &&
    pinned.length === 0 &&
    (!cards || cards.length === 0) // Check if cards is not null or empty
  ) {
    return (
      <AppPage banner={<GenericBanner text={t('Summary')} />}>
        <EmptyRecordsPlaceholder />
      </AppPage>
    );
  }

  return (
    <AppPage banner={<GenericBanner text={t('Summary')} />}>
      <div className="relative mx-auto grid grid-cols-6 items-start gap-4 px-4 py-4 lg:max-w-7xl lg:px-8">
        <ResultsDigestCard />
        {sortedCards.map((card) => {
          if (!card.is_visible) return null;
          switch (card.type) {
            case 'pinned':
              return <BookmarkedListCard key={card.type} items={pinned} />;
            case 'medications':
              return <MedicationsListCard key={card.type} items={meds} />;
            case 'conditions':
              return <ConditionsListCard key={card.type} items={cond} />;
            case 'immunizations':
              return <ImmunizationListCard key={card.type} items={imm} />;
            case 'careplans':
              return <CarePlanListCard key={card.type} items={careplan} />;
            case 'allergies':
              return (
                <AllergyIntoleranceListCard key={card.type} items={allergy} />
              );
            default:
              return null;
          }
        })}
        <TrackersSummaryCard />
      </div>
      <Modal open={showEditModal} setOpen={setShowEditModal}>
        <ModalHeader
          title={t('Edit Layout')}
          setClose={() => setShowEditModal(false)}
        />
        <div className="p-4 relative">
          <p className="max-w-lg">
            {t(
              'Drag and drop the cards to change the order you see them on your summary dashboard.',
            )}
          </p>
          <div className="my-4">
            <DragDropContext onDragEnd={onDragEnd}>
              <Droppable droppableId="droppableCards">
                {(provided) => (
                  <div
                    {...provided.droppableProps}
                    ref={provided.innerRef}
                    className="border inset bg-gray-50 rounded-md p-2 py-6"
                  >
                    {sortedCards
                      // Drop any unknown/legacy card types (e.g. the removed
                      // recommendations card) so the editor only lists real cards.
                      .filter((i) => i.type in CardTypeToDisplayMap)
                      .map((card, index) => (
                        <Draggable
                          key={card.type}
                          draggableId={card.type}
                          index={index}
                        >
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              className={`flex justify-between overflow-hidden bg-white px-4 py-4 my-2 shadow sm:rounded-md sm:px-6 ${snapshot.isDragging ? 'border border-primary-400' : ''}`}
                            >
                              <div className="flex justify-center align-middle items-center h-full">
                                {t(CardTypeToDisplayMap[card.type])}
                              </div>
                              <div className="flex justify-center align-middle items-center h-full">
                                <button
                                  type="button"
                                  aria-pressed={card.is_visible}
                                  aria-label={`${t('Show')}: ${t(CardTypeToDisplayMap[card.type])}`}
                                  className="mx-1 inline-flex h-9 w-9 items-center justify-center"
                                  onClick={() => {
                                    reducer({
                                      type: ActionTypes.UPDATE_CARD,
                                      data: {
                                        ...card,
                                        is_visible: !card.is_visible,
                                      },
                                    });
                                  }}
                                >
                                  {card.is_visible ? (
                                    <EyeIcon className="h-auto w-4 text-primary-800" />
                                  ) : (
                                    <EyeSlashIcon className="h-auto w-4 text-gray-600" />
                                  )}
                                </button>
                                <p className="h-full text-center align-middle text-xl">
                                  :::
                                </p>
                              </div>
                            </div>
                          )}
                        </Draggable>
                      ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          </div>
        </div>
      </Modal>
      <button
        type="button"
        className="text-primary-700 mx-auto mb-6 flex min-h-9 items-center justify-center rounded-md px-3 text-sm font-semibold hover:bg-gray-100"
        onClick={() => {
          setShowEditModal(true);
        }}
      >
        <p>{t('Edit Layout')}</p>
        <PencilSquareIcon className="ms-1 h-4 w-4" />
      </button>
    </AppPage>
  );
}

export default SummaryTab;
