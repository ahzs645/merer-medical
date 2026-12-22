import { Disclosure } from '@headlessui/react';
import { ChevronRightIcon } from '@heroicons/react/20/solid';
import {
  CCDAValueList,
  CCDAValueRow,
  takenOn,
  withUnit,
} from './CCDAValueList';
import { CCDAResultItem } from './parseCCDA/parseCCDAResultsSection';

export function ResultComponentSection({
  matchingSectionsDisplayName,
  data,
  uniqueDates,
}: {
  matchingSectionsDisplayName: string;
  data: Record<string, CCDAResultItem>;
  uniqueDates: Set<string | null>;
}) {
  return (
    <Disclosure>
      {({ open }) => (
        <>
          <Disclosure.Button className="mb-1 w-full rounded-md bg-gray-50 p-1 font-bold">
            <div className="flex w-full items-center justify-between text-start">
              {matchingSectionsDisplayName}
              <ChevronRightIcon
                className={`h-8 w-8 rounded duration-150 active:scale-95 active:bg-slate-50 ${
                  open ? 'rotate-90 transform' : ''
                }`}
              />
            </div>
          </Disclosure.Button>
          <Disclosure.Panel className="m-1 text-sm text-gray-800">
            <CCDAValueList footer={takenOn('Results taken at', uniqueDates)}>
              {Object.entries(data).map(([key, v]) => (
                <CCDAValueRow
                  key={key}
                  title={v.title}
                  value={v.value}
                  unit={v.unit}
                  note={
                    v.referenceRangeLow && v.referenceRangeHigh
                      ? `Range: ${v.referenceRangeLow} - ${withUnit(v.referenceRangeHigh, v.unit)}`
                      : v.referenceRangeText
                        ? `Range: ${v.referenceRangeText}`
                        : undefined
                  }
                  outOfRange={Boolean(v.isOutOfRange)}
                />
              ))}
            </CCDAValueList>
          </Disclosure.Panel>
        </>
      )}
    </Disclosure>
  );
}
