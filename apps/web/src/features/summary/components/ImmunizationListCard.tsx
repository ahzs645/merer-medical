import { Disclosure, Transition } from '@headlessui/react';
import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { formatRecordDate } from '../../../shared/utils/dateFormatters';
import { BundleEntry, Immunization } from 'fhir/r2';
import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import {
  mapImmunizationDocument,
  wasGiven,
} from '../../immunizations/utils/immunizationRecords';
import { CardBase } from '../../connections/components/CardBase';

function getVaccineCode(item: ClinicalDocument<BundleEntry<Immunization>>) {
  let code = item.data_record.raw.resource?.vaccineCode?.coding?.filter((i) =>
    i.system?.endsWith('cvx'),
  )?.[0];
  if (!code) {
    code = item.data_record.raw.resource?.vaccineCode?.coding?.filter((i) =>
      i.system?.endsWith('ndc'),
    )?.[0];
  }
  return code?.code || '';
}

function groupBy<T, U>(list: T[], keyGetter: (arg: T) => U): Map<U, T[]> {
  const map = new Map();
  list.forEach((item) => {
    const key = keyGetter(item);
    const collection = map.get(key);
    if (!collection) {
      map.set(key, [item]);
    } else {
      collection.push(item);
    }
  });
  return map;
}

export function ImmunizationListCard({
  items,
}: {
  items: ClinicalDocument<BundleEntry<Immunization>>[];
}) {
  // A refused or withdrawn dose is not one the reader has had.
  const given = items.filter((item) => wasGiven(mapImmunizationDocument(item)));
  if (given.length === 0) return null;
  const sortItems = groupBy<
    ClinicalDocument<BundleEntry<Immunization>>,
    string
  >(given, getVaccineCode);

  return (
    <div className="col-span-6 sm:col-span-3 ">
      <Disclosure defaultOpen={true}>
        {({ open }) => (
          <>
            <Disclosure.Button className="min-h-9 w-full font-bold">
              <div className="flex w-full items-center justify-between py-6 text-xl font-extrabold">
                Immunizations
                <ChevronDownIcon
                  className={`h-8 w-8 rounded duration-150 active:scale-95 active:bg-slate-50 ${
                    open ? 'rotate-180 transform' : ''
                  }`}
                />
              </div>
            </Disclosure.Button>
            <Transition
              enter="transition duration-100 ease-out"
              enterFrom="transform scale-95 opacity-0"
              enterTo="transform scale-100 opacity-100"
              leave="transition duration-75 ease-out"
              leaveFrom="transform scale-100 opacity-100"
              leaveTo="transform scale-95 opacity-0"
            >
              <Disclosure.Panel className="">
                <CardBase>
                  <div className="min-w-0 flex-1">
                    {[...sortItems.entries()].map(([key, item]) => (
                      <div className="py-2" key={item?.[0].id}>
                        <Disclosure defaultOpen={false}>
                          {({ open }) => (
                            <>
                              <Disclosure.Button className="min-h-9 w-full">
                                <p className="text-sm font-bold text-gray-900 md:text-base flex w-full items-center text-start">
                                  {item?.[0].metadata?.display_name}{' '}
                                  {!open ? `(${item?.length})` : ''}
                                  <ChevronDownIcon
                                    className={`ms-1 h-auto w-4 rounded duration-150 active:scale-95 active:bg-slate-50 ${
                                      open ? 'rotate-180 transform' : ''
                                    }`}
                                  />
                                </p>
                              </Disclosure.Button>
                              <Disclosure.Panel className="">
                                <ul className="truncate ps-2 text-sm font-medium text-gray-800">
                                  {item.map((x) => (
                                    <li key={x.id}>
                                      {`• ${formatRecordDate(
                                        x.metadata?.date,
                                        '',
                                      )}`}
                                    </li>
                                  ))}
                                </ul>
                              </Disclosure.Panel>
                            </>
                          )}
                        </Disclosure>
                      </div>
                    ))}
                  </div>
                </CardBase>
              </Disclosure.Panel>
            </Transition>
          </>
        )}
      </Disclosure>
    </div>
  );
}
