import { Fragment } from 'react';

import { CCDAValueList, CCDAValueRow, takenOn } from './CCDAValueList';
import { CCDASocialHistoryItem } from './parseCCDA/parseCCDASocialHistorySection';

/** What was recorded, with the details that belong to it set in under it. */
function SocialHistoryRows({
  items,
}: {
  items: Record<string, CCDASocialHistoryItem>;
}) {
  return (
    <>
      {Object.entries(items).map(([key, item]) => (
        <Fragment key={key}>
          <CCDAValueRow title={item.title} value={item.value} />
          {item.entityRelationships &&
            Object.keys(item.entityRelationships).length > 0 && (
              <div className="divide-y divide-gray-200 ps-4">
                <SocialHistoryRows items={item.entityRelationships} />
              </div>
            )}
        </Fragment>
      ))}
    </>
  );
}

export function SocialHistoryComponentSection({
  data,
  uniqueDates,
}: {
  data: Record<string, CCDASocialHistoryItem>;
  uniqueDates: Set<string | null>;
}) {
  return (
    <CCDAValueList footer={takenOn('Results taken at', uniqueDates)}>
      <SocialHistoryRows items={data} />
    </CCDAValueList>
  );
}
