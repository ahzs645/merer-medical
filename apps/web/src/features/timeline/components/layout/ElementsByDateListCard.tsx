import {
  BundleEntry,
  AllergyIntolerance,
  Condition,
  DiagnosticReport,
  DocumentReference,
  Encounter,
  FhirResource,
  Immunization,
  MedicationOrder,
  MedicationStatement,
  Observation,
  Procedure,
} from 'fhir/r2';
import {
  MedicationRequest,
  BundleEntry as R4BundleEntry,
  Coverage,
  CarePlan,
  CareTeam,
  Goal,
  Appointment,
  Specimen,
  ServiceRequest,
} from 'fhir/r4';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  getEncounterClass,
  getEncounterLocation,
  getDiagnosticReportPerformer,
  getObservationPerformer,
  getProcedurePerformer,
  getAllergyIntoleranceDisplayName,
  getMedicationOrderDisplayName,
} from '../../../../shared/utils/fhirAccessHelpers';

import { Transition } from '@headlessui/react';
import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { MapPinIcon, UserIcon } from '@heroicons/react/24/outline';

import { ClinicalDocument } from '../../../../models/clinical-document/ClinicalDocument.type';
import { CardBase } from '../../../connections/components/CardBase';
import { useConnectionDocs } from '../../../connections/hooks/useConnectionDoc';
import { AllergyIntoleranceCard } from '../cards/AllergyIntoleranceCard';
import { AppointmentCard } from '../cards/AppointmentCard';
import { CarePlanCard } from '../cards/CarePlanCard';
import { CareTeamCard } from '../cards/CareTeamCard';
import { ConditionCard } from '../cards/ConditionCard';
import { ConsentCard } from '../cards/ConsentCard';
import { CoverageCard } from '../cards/CoverageCard';
import { DiagnosticReportCard } from '../cards/DiagnosticReportCard';
import {
  DocumentReferenceAttachmentCard,
  DocumentReferenceCard,
} from '../cards/DocumentReferenceCard';
import { EncounterCard } from '../cards/EncounterCard';
import { GoalCard } from '../cards/GoalCard';
import { FamilyMemberHistoryCard } from '../cards/FamilyMemberHistoryCard';
import { ImmunizationCard } from '../cards/ImmunizationCard';
import { MedicationCard } from '../cards/MedicationCard';
import { MedicationOrderCard } from '../cards/MedicationOrderCard';
import { MedicationRequestCard } from '../cards/MedicationRequestCard';
import { ObservationCard } from '../cards/ObservationCard';
import { ProcedureCard } from '../cards/ProcedureCard';
import { SpecimenCard } from '../cards/SpecimenCard';
import { ServiceRequestCard } from '../cards/ServiceRequestCard';
import { TimelineCardTitle } from '../TimelineCardTitle';
import { useClinicalDoc } from '../../../../shared/hooks/useClinicalDoc';
import { CCDAStructureDefinitionKeys2_1 } from '../document-reference/CCDAStructureDefinitionKeys2_1';
import useIntersectionObserver from '../../../../shared/hooks/useIntersectionObserver';
import { checkIfXmlIsCCDA } from '../document-reference/ShowDocumentReferenceAttachmentExpandable';
import { parseCCDA } from '../document-reference/parseCCDA/parseCCDA';
import parse, { HTMLReactParserOptions, domToReact } from 'html-react-parser';
import DOMPurify from 'dompurify';
import { getTimelineRecordElementId } from '../../utils/timelineAnchors';
import {
  buildTimelineCardTitle,
  getObservationGroup,
  getTimelineCategories,
  OBSERVATION_GROUPS,
} from '../../utils/timelineCategories';
import { useInterfaceLanguage } from '../../../../app/providers/InterfaceLanguageProvider';
import {
  TIMELINE_PREVIEW_LIMIT,
  TimelinePreviewList,
  TimelinePreviewMore,
} from './TimelinePreviewList';

const options: HTMLReactParserOptions = {
  replace(domNode) {
    if ((domNode as unknown as Element).tagName === 'content') {
      return (
        <p className="whitespace-pre-line">
          {domToReact(
            [...((domNode as unknown as Element).children as any)],
            options,
          )}
        </p>
      );
    }
    // else if ((domNode as unknown as Element).tagName === 'br') {
    //   return <></>;
    // }
    return domNode;
  },
};

function DocumentListItem({
  item,
}: {
  item: ClinicalDocument<BundleEntry<DocumentReference>>;
}) {
  const [ccda, setCCDA] = useState<
      | Partial<Record<CCDAStructureDefinitionKeys2_1, string | JSX.Element>>
      | undefined
    >(undefined),
    attachmentUrl = item.data_record.raw.resource?.content?.[0].attachment.url,
    attachment = useClinicalDoc(attachmentUrl),
    [hasLoadedDocument, setHasLoadedDocument] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  const entry = useIntersectionObserver(ref, {});
  const isVisible = !!entry?.isIntersecting;

  useEffect(() => {
    if (isVisible) {
      if (
        attachment?.get('data_record.content_type') === 'application/xml' &&
        checkIfXmlIsCCDA(attachment.get('data_record.raw'))
      ) {
        const parsedDoc = parseCCDA(attachment.get('data_record.raw'), true);
        setHasLoadedDocument(true);
        setCCDA(parsedDoc);
      } else {
        setHasLoadedDocument(true);
      }
    }
  }, [isVisible, attachment]);

  const sanitizedData = useMemo(() => {
    const data = (ccda?.HISTORY_OF_PRESENT_ILLNESS_SECTION ||
      ccda?.PROGRESS_NOTE) as string;
    return parse(DOMPurify.sanitize(data), options);
  }, [ccda?.HISTORY_OF_PRESENT_ILLNESS_SECTION, ccda?.PROGRESS_NOTE]);

  const hasTextData =
    ccda?.HISTORY_OF_PRESENT_ILLNESS_SECTION || ccda?.PROGRESS_NOTE;

  return (
    <>
      <li
        id={getTimelineRecordElementId(item.id)}
        className="scroll-mt-24 break-words text-sm font-medium text-gray-900"
        ref={ref}
      >
        <bdi>{item.metadata?.display_name}</bdi>
      </li>
      {hasLoadedDocument && hasTextData ? (
        <p className="w-full min-w-full shadow-inner bg-gray-50 rounded-md my-2 max-h-48 overflow-y-auto overflow-x-auto p-2 sm:prose prose-sm prose-neutral [&_table]:table-auto [&_tr]:border-b [&_caption]:text-center">
          {sanitizedData}
        </p>
      ) : null}
    </>
  );
}

function DispayDocumentReferencesOrAttachmentTimelineItem(props: {
  documentReferences: ClinicalDocument<BundleEntry<FhirResource>>[];
  documentReferenceAttachments: ClinicalDocument<BundleEntry<FhirResource>>[];
}) {
  const docsToDisplay = [
    ...props.documentReferences,
    ...props.documentReferenceAttachments,
  ];
  const { t } = useInterfaceLanguage();
  return (
    <div className="mb-3">
      <PreviewLabel title={t('Documents')} />
      <ul aria-label="Documents">
        {docsToDisplay.slice(0, TIMELINE_PREVIEW_LIMIT).map((item, index) => (
          <DocumentListItem
            key={`${item.id ?? item.metadata?.id ?? 'doc'}-${index}`}
            item={item as ClinicalDocument<BundleEntry<DocumentReference>>}
          />
        ))}
      </ul>
      <TimelinePreviewMore total={docsToDisplay.length} />
    </div>
  );
}

/** Small and grey: what happened is the record's name, not its category. */
function PreviewLabel({ title }: { title: string }) {
  return (
    <p className="text-xs font-semibold text-gray-500">
      <bdi>{title}</bdi>
    </p>
  );
}

export const ElementsByDateListCard = memo(function ElementsByDateListCard({
  itemList,
}: {
  itemList: ClinicalDocument<BundleEntry<FhirResource>>[];
}) {
  const immunizations = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'immunization')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    conditions = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'condition')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    procedures = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'procedure')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    consents = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'consent')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    observations = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'observation')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    medicationStatements = useMemo(
      () =>
        itemList
          .filter(
            (item) => item.data_record.resource_type === 'medicationstatement',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    medicationRequests = useMemo(
      () =>
        itemList
          .filter(
            (item) => item.data_record.resource_type === 'medicationrequest',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    diagnosticReports = useMemo(
      () =>
        itemList
          .filter(
            (item) => item.data_record.resource_type === 'diagnosticreport',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    documentReferences = useMemo(
      () =>
        itemList
          .filter(
            (item) => item.data_record.resource_type === 'documentreference',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    documentReferenceAttachments = useMemo(
      () =>
        itemList
          .filter(
            (item) =>
              item.data_record.resource_type === 'documentreference_attachment',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    encounters = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'encounter')
          .filter(
            (item) => getEncounterClass(item) || getEncounterLocation(item),
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<BundleEntry<Encounter>>[],
      [itemList],
    ),
    coverages = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'coverage')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<R4BundleEntry<Coverage>>[],
      [itemList],
    ),
    carePlans = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'careplan')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<R4BundleEntry<CarePlan>>[],
      [itemList],
    ),
    careTeams = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'careteam')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<R4BundleEntry<CareTeam>>[],
      [itemList],
    ),
    // A day whose only record is a referral rendered as nothing at all: with
    // no category and no section, `titleFields` came back empty and the whole
    // group returned null.
    referrals = useMemo(
      () =>
        itemList.filter(
          (item) => item.data_record.resource_type === 'servicerequest',
        ),
      [itemList],
    ),
    goals = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'goal')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<R4BundleEntry<Goal>>[],
      [itemList],
    ),
    appointments = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'appointment')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<R4BundleEntry<Appointment>>[],
      [itemList],
    ),
    specimens = useMemo(
      () =>
        itemList
          .filter((item) => item.data_record.resource_type === 'specimen')
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<R4BundleEntry<Specimen>>[],
      [itemList],
    ),
    allergyIntolerances = useMemo(
      () =>
        itemList
          .filter(
            (item) => item.data_record.resource_type === 'allergyintolerance',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<BundleEntry<AllergyIntolerance>>[],
      [itemList],
    ),
    familyMemberHistories = useMemo(
      () =>
        itemList
          .filter(
            (item) => item.data_record.resource_type === 'familymemberhistory',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }),
      [itemList],
    ),
    medicationOrders = useMemo(
      () =>
        itemList
          .filter(
            (item) => item.data_record.resource_type === 'medicationorder',
          )
          .sort((a, b) => {
            if (a.metadata?.display_name && b.metadata?.display_name) {
              return a.metadata.display_name.localeCompare(
                b.metadata.display_name,
              );
            }
            return 0;
          }) as ClinicalDocument<BundleEntry<MedicationOrder>>[],
      [itemList],
    );

  const [expanded, setExpanded] = React.useState(false);
  const detailsId = React.useId();
  const { t } = useInterfaceLanguage();

  // One category, so one preview limit across all medication resource types.
  // The individual arrays are retained unchanged for the expanded detail.
  const medications = useMemo(
    () => [...medicationStatements, ...medicationRequests, ...medicationOrders],
    [medicationStatements, medicationRequests, medicationOrders],
  );

  // Shared with the timeline so a date whose records render nothing can be
  // skipped entirely rather than shown as an empty card.
  const titleFields = useMemo(
    () => getTimelineCategories(itemList),
    [itemList],
  );

  const uniqueConnectionIds = useMemo(() => {
    const uniqueDocs = new Set(
      itemList.map((item) => item.connection_record_id),
    );
    return Array.from(uniqueDocs);
  }, [itemList]);

  const uniqueAuthors = useMemo(() => {
    const performers = itemList
      .map((item) => {
        switch (item.data_record.resource_type) {
          case 'diagnosticreport':
            return getDiagnosticReportPerformer(item);
          case 'observation':
            return getObservationPerformer(item);
          case 'procedure':
            return getProcedurePerformer(item);
          default:
            return undefined;
        }
      })
      .filter(Boolean);
    return Array.from(new Set(performers));
  }, [itemList]);

  const connectionDocs = useConnectionDocs(uniqueConnectionIds);

  const title = buildTimelineCardTitle(titleFields, t);

  // Nothing in this group has a section in the card body: rendering it would
  // put a clinic name under a generic title with no records beneath it.
  if (titleFields.length === 0) {
    return null;
  }

  return (
    <CardBase>
      <div className="min-w-0 flex-1 flex-col">
        {/* The sections below say the same thing, so this is only for someone
            moving through the page by its headings. */}
        <h2 className="sr-only">{title}</h2>
        {encounters.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Encounters')} />
            <TimelinePreviewList
              label="Encounters"
              items={encounters}
              renderItem={(item) => (
                <>
                  {/* One run of inline text, not two `inline-block` boxes
                      with a dash between them: an inline-block does not break
                      inside, so a long location moved down as a whole and left
                      "Manual -" alone on the line above, reading like a
                      truncation. A trailing separator with nothing after it
                      was the other half of that — it is only drawn when there
                      is something on both sides of it. */}
                  {getEncounterClass(item) ? (
                    <span className="capitalize">
                      {getEncounterClass(item)}
                    </span>
                  ) : null}
                  {getEncounterClass(item) && getEncounterLocation(item)
                    ? ' · '
                    : null}
                  {getEncounterLocation(item) ? (
                    <span>{getEncounterLocation(item)}</span>
                  ) : null}
                </>
              )}
            />
          </div>
        )}
        {(documentReferences.length > 0 ||
          documentReferenceAttachments.length > 0) && (
          <DispayDocumentReferencesOrAttachmentTimelineItem
            documentReferences={documentReferences}
            documentReferenceAttachments={documentReferenceAttachments}
          />
        )}
        {procedures.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Procedures')} />
            <TimelinePreviewList label="Procedures" items={procedures} />
          </div>
        )}
        {consents.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Consents')} />
            <TimelinePreviewList label="Consents" items={consents} />
          </div>
        )}
        {diagnosticReports.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Lab Panels')} />
            <TimelinePreviewList
              label="Lab Panels"
              items={diagnosticReports}
              getItemId={(item) => getTimelineRecordElementId(item.id)}
              renderItem={(item) =>
                item.metadata?.display_name
                  ?.replace(/- final result/gi, '')
                  .replace(/- final/gi, '')
              }
            />
          </div>
        )}
        {OBSERVATION_GROUPS.map((group) => {
          const items = observations.filter(
            (item) => getObservationGroup(item) === group,
          );
          if (items.length === 0) return null;
          return (
            <div key={group} className="mb-3">
              <PreviewLabel title={t(group)} />
              <TimelinePreviewList
                label={group}
                items={items}
                renderItem={(item) =>
                  item.metadata?.display_name
                    ?.replace(/- final result/gi, '')
                    .replace(/- final/gi, '')
                }
              />
            </div>
          );
        })}
        {immunizations.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Immunizations')} />
            <TimelinePreviewList label="Immunizations" items={immunizations} />
          </div>
        )}
        {conditions.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Conditions')} />
            <TimelinePreviewList label="Conditions" items={conditions} />
          </div>
        )}
        {medications.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Medications')} />
            <TimelinePreviewList
              label="Medications"
              items={medications}
              renderItem={(item) =>
                item.data_record.resource_type === 'medicationorder'
                  ? getMedicationOrderDisplayName(item)
                  : item.metadata?.display_name
              }
            />
          </div>
        )}
        {coverages.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Coverage')} />
            <TimelinePreviewList label="Coverage" items={coverages} />
          </div>
        )}
        {carePlans.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Care Plans')} />
            <TimelinePreviewList label="Care Plans" items={carePlans} />
          </div>
        )}
        {careTeams.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Care Teams')} />
            <TimelinePreviewList label="Care Teams" items={careTeams} />
          </div>
        )}
        {referrals.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Referrals')} />
            <TimelinePreviewList label="Referrals" items={referrals} />
          </div>
        )}
        {goals.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Goals')} />
            <TimelinePreviewList label="Goals" items={goals} />
          </div>
        )}
        {appointments.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Appointments')} />
            <TimelinePreviewList label="Appointments" items={appointments} />
          </div>
        )}
        {specimens.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Specimens')} />
            <TimelinePreviewList label="Specimens" items={specimens} />
          </div>
        )}
        {allergyIntolerances.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Allergies')} />
            <TimelinePreviewList
              label="Allergies"
              items={allergyIntolerances}
              renderItem={getAllergyIntoleranceDisplayName}
            />
          </div>
        )}
        {familyMemberHistories.length > 0 && (
          <div className="mb-3">
            <PreviewLabel title={t('Family History')} />
            <TimelinePreviewList
              label="Family History"
              items={familyMemberHistories}
            />
          </div>
        )}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 pb-1.5 text-xs text-gray-600 md:text-sm">
            {connectionDocs.map((conn, index) =>
              conn?.get('name') ? (
                // One line, cut with an ellipsis: a merged package's source
                // name ("Consolidated medical record (Mayo 2026, Johns Hopkins
                // 2024, …)") otherwise runs to four.
                <p
                  key={conn?.get('id') ?? index}
                  title={conn?.get('name')}
                  className="flex min-w-0 items-center"
                >
                  <MapPinIcon
                    className="me-1 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate">{conn?.get('name')}</span>
                </p>
              ) : null,
            )}
            {uniqueAuthors.map((author, index) => (
              <p
                key={`${author ?? 'author'}-${index}`}
                className="flex min-w-0 items-center"
              >
                <UserIcon
                  className="me-1 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">{author}</span>
              </p>
            ))}
          </div>
          <button
            type="button"
            className="-me-2 inline-flex min-h-9 shrink-0 items-center gap-x-1 rounded-md px-2 text-sm font-semibold text-primary-700 hover:bg-gray-50"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            aria-controls={detailsId}
          >
            {expanded ? t('Hide details') : t('Details')}
            <ChevronDownIcon
              className={`h-4 w-4 duration-150 ${expanded ? 'rotate-180 transform' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
        <Transition
          show={expanded}
          enter="transition-all transform duration-150 origin-top"
          enterFrom="opacity-0 scale-y-0"
          enterTo="opacity-100 scale-y-100"
          leave="transition-all transform duration-150 origin-top"
          leaveFrom="opacity-100 scale-y-100"
          leaveTo="opacity-0 scale-y-0"
        >
          <div id={detailsId} className="mt-4">
            {encounters.map((item) => (
              <div key={item.id} className="my-2">
                <EncounterCard
                  key={item.id}
                  item={item as ClinicalDocument<BundleEntry<Encounter>>}
                />
              </div>
            ))}
            {documentReferences.map((item) => (
              <div key={item.id} className="my-2">
                <DocumentReferenceCard
                  key={item.id}
                  item={
                    item as ClinicalDocument<BundleEntry<DocumentReference>>
                  }
                />
              </div>
            ))}
            {documentReferenceAttachments.map((item) => (
              <div key={item.id} className="my-2">
                <DocumentReferenceAttachmentCard
                  key={item.id}
                  item={item as unknown as ClinicalDocument<string>}
                />
              </div>
            ))}
            {procedures.map((item) => (
              <div key={item.id} className="my-2">
                <ProcedureCard
                  key={item.id}
                  item={item as ClinicalDocument<BundleEntry<Procedure>>}
                />
              </div>
            ))}
            {consents.map((item) => (
              <div key={item.id} className="my-2">
                <ConsentCard key={item.id} item={item} />
              </div>
            ))}
            {diagnosticReports.map((item) => (
              <div key={item.id} className="my-2">
                <DiagnosticReportCard
                  key={item.id}
                  item={item as ClinicalDocument<BundleEntry<DiagnosticReport>>}
                />
              </div>
            ))}
            {observations.map((item) => (
              <div key={item.id} className="my-2">
                <ObservationCard
                  key={item.id}
                  item={item as ClinicalDocument<BundleEntry<Observation>>}
                />
              </div>
            ))}
            {immunizations.map((item) => (
              <div key={item.id} className="my-2">
                <ImmunizationCard
                  key={item.id}
                  item={item as ClinicalDocument<BundleEntry<Immunization>>}
                />
              </div>
            ))}
            {familyMemberHistories.map((item) => (
              <div key={item.id} className="my-2">
                <FamilyMemberHistoryCard key={item.id} item={item} />
              </div>
            ))}
            {conditions.map((item) => (
              <div key={item.id} className="my-2">
                <ConditionCard
                  key={item.id}
                  item={item as ClinicalDocument<BundleEntry<Condition>>}
                />
              </div>
            ))}
            {medicationStatements.map((item) => (
              <div key={item.id} className="my-2">
                <MedicationCard
                  key={item.id}
                  item={
                    item as ClinicalDocument<BundleEntry<MedicationStatement>>
                  }
                />
              </div>
            ))}
            {medicationRequests.map((item) => (
              <div key={item.id} className="my-2">
                <MedicationRequestCard
                  key={item.id}
                  item={
                    item as unknown as ClinicalDocument<
                      R4BundleEntry<MedicationRequest>
                    >
                  }
                />
              </div>
            ))}
            {medicationOrders.map((item) => (
              <div key={item.id} className="my-2">
                <MedicationOrderCard key={item.id} item={item} />
              </div>
            ))}
            {coverages.map((item) => (
              <div key={item.id} className="my-2">
                <CoverageCard key={item.id} item={item} />
              </div>
            ))}
            {carePlans.map((item) => (
              <div key={item.id} className="my-2">
                <CarePlanCard key={item.id} item={item} />
              </div>
            ))}
            {careTeams.map((item) => (
              <div key={item.id} className="my-2">
                <CareTeamCard key={item.id} item={item} />
              </div>
            ))}
            {referrals.map((item) => (
              <div key={item.id} className="my-2">
                <ServiceRequestCard
                  item={item as ClinicalDocument<R4BundleEntry<ServiceRequest>>}
                />
              </div>
            ))}
            {goals.map((item) => (
              <div key={item.id} className="my-2">
                <GoalCard key={item.id} item={item} />
              </div>
            ))}
            {appointments.map((item) => (
              <div key={item.id} className="my-2">
                <AppointmentCard key={item.id} item={item} />
              </div>
            ))}
            {specimens.map((item) => (
              <div key={item.id} className="my-2">
                <SpecimenCard key={item.id} item={item} />
              </div>
            ))}
            {allergyIntolerances.map((item) => (
              <div key={item.id} className="my-2">
                <AllergyIntoleranceCard key={item.id} item={item} />
              </div>
            ))}
          </div>
        </Transition>
      </div>
    </CardBase>
  );
});
