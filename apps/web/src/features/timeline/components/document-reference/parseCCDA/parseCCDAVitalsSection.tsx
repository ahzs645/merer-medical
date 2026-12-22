import { LOINC_CODE_SYSTEM } from '../ShowDocumentReferenceAttachmentExpandable';
import { CCDAValueList, CCDAValueRow, takenOn } from '../CCDAValueList';
import { type CCDASections, getMatchingSections } from './parseCCDA';

export function parseCCDAVitalsSection(
  sections: CCDASections,
  id: string[] | string,
) {
  const matchingSections = getMatchingSections(sections, id);

  if (!matchingSections) {
    return null;
  }

  const sectionComponents = [
    ...(matchingSections as unknown as HTMLElement[]),
  ]?.map((e) =>
    [...e.getElementsByTagName('entry')].map((x) =>
      x.getElementsByTagName('component'),
    ),
  )?.[0];

  if (!sectionComponents) {
    return null;
  }

  const extractedVital: Record<
    string,
    {
      title: string;
      value: string | null;
      unit: string | null;
      datetime: string | null;
      statusCode: string | null;
    }
  > = {};
  for (const components of sectionComponents) {
    for (const [index, component] of [...components].entries()) {
      const codeId = component
        ?.getElementsByTagName('code')[0]
        .getAttribute('code');
      const codeSystem = component
        ?.getElementsByTagName('code')[0]
        .getAttribute('codeSystem');
      const codeDisplayName = component
        ?.getElementsByTagName('code')[0]
        .getAttribute('displayName');

      if (codeSystem === LOINC_CODE_SYSTEM && codeId) {
        const datetime =
          component
            ?.getElementsByTagName('effectiveTime')?.[0]
            ?.getAttribute('value') || null;
        // Keyed by time as well: a second reading used to replace the first.
        extractedVital[`${codeId} ${datetime}`] = {
          title:
            codeDisplayName ||
            component?.getElementsByTagName('originalText')?.[0]?.textContent ||
            '',
          value:
            component
              ?.getElementsByTagName('value')?.[0]
              ?.getAttribute('value') ||
            component
              ?.getElementsByTagName('value')?.[0]
              ?.getAttribute('displayName'),
          unit: component
            ?.getElementsByTagName('value')?.[0]
            ?.getAttribute('unit'),
          datetime,
          statusCode: component
            ?.getElementsByTagName('statusCode')?.[0]
            ?.getAttribute('code'),
        };
      }
    }
  }
  // One list per time taken: a single date line under them all could not say
  // which reading was which.
  const byDate = new Map<string, (typeof extractedVital)[string][]>();
  for (const vital of Object.values(extractedVital)) {
    const date = vital.datetime || '';
    byDate.set(date, [...(byDate.get(date) || []), vital]);
  }

  return (
    <>
      {[...byDate]
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([date, vitals]) => (
          <CCDAValueList key={date} footer={takenOn('Vitals taken at', [date])}>
            {vitals.map((vital) => (
              <CCDAValueRow
                key={vital.title}
                title={vital.title}
                value={vital.value}
                unit={vital.unit}
              />
            ))}
          </CCDAValueList>
        ))}
    </>
  );
}
