import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useState } from 'react';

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
}: {
  document: ClinicalDocument;
  /** What the card already says, so it is not said twice. */
  title: string;
}) {
  const { t } = useInterfaceLanguage();
  const [open, setOpen] = useState(false);
  const facts = open ? recordFacts(getFhirResource(document), title) : [];

  return (
    <div className="mt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${t('Details')}: ${title}`}
        onClick={() => setOpen((shown) => !shown)}
        className="text-primary-700 hover:text-primary-900 inline-flex min-h-9 items-center gap-1 text-sm font-semibold"
      >
        {t('Details')}
        <ChevronDownIcon
          aria-hidden="true"
          className={`h-4 w-4 ${open ? 'rotate-180' : ''}`}
        />
      </button>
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
