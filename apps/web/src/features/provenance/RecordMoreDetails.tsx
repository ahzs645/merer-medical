import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useState, type ReactNode } from 'react';

import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { getFhirResource } from '../../shared/utils/fhirResource';
import { recordFacts } from '../../shared/utils/recordFacts';
import { ProvenancePanel } from './ProvenancePanel';

/**
 * The rest of a record, opened in place.
 *
 * Goals, referrals, care plans and procedures were cards with a name and a
 * date and nowhere to go, so a note or the clinician who asked for it could be
 * in the record and not on any screen.
 */
export function RecordMoreDetails({
  document,
  title,
  lead,
}: {
  document: ClinicalDocument;
  /** What the card already says, so it is not said twice. */
  title: string;
  /** The card's last line, which the button shares. */
  lead?: ReactNode;
}) {
  const { t } = useInterfaceLanguage();
  const [open, setOpen] = useState(false);
  const facts = open ? recordFacts(getFhirResource(document), title) : [];

  return (
    <div className="mt-1">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 text-xs text-gray-600">{lead}</div>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${t('Details')}: ${title}`}
          onClick={() => setOpen((shown) => !shown)}
          className="text-primary-700 hover:text-primary-900 -me-1 inline-flex min-h-9 shrink-0 items-center gap-1 px-1 text-sm font-semibold"
        >
          {t('Details')}
          <ChevronDownIcon
            aria-hidden="true"
            className={`h-4 w-4 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>
      {open && (
        <div className="mt-2 space-y-3">
          {facts.length > 0 && (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {facts.map((fact, index) => (
                <div key={`${fact.label}-${index}`} className="min-w-0">
                  <dt className="font-medium text-gray-600">{t(fact.label)}</dt>
                  <dd className="whitespace-pre-line break-words text-gray-900">
                    <bdi>{fact.value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <ProvenancePanel document={document} />
        </div>
      )}
    </div>
  );
}
