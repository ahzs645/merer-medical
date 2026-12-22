/* eslint-disable no-case-declarations */
import {
  CCDAStructureDefinition2_1,
  CCDAStructureDefinitionKeys2_1,
} from '../CCDAStructureDefinitionKeys2_1';
import parse from 'date-fns/parse';
import {
  DisplayCCDAResultsSection,
  parseCCDAResultsSection,
} from './parseCCDAResultsSection';
import { parseCCDAVitalsSection } from './parseCCDAVitalsSection';
import { parseCCDAHPISection } from './parseCCDAHPISection';
import {
  DisplayCCDASocialHistorySection,
  parseCCDASocialHistorySection,
} from './parseCCDASocialHistorySection';
import {
  DisplayCCDAAssesmentSection,
  parseCCDAAssesmentSection,
} from './parseCCDAAssesmentSection';
import {
  DisplayCCDAEncounterSection,
  parseCCDAEncounterSection,
} from './parseCCDAEncounterSection';
import {
  DisplayCCDACareTeamSection,
  parseCCDACareTeamSection,
} from './parseCCDACareTeamSection';
import {
  parseCCDAPlanOfTreatmentSection,
  DisplayCCDAPlanOfTreatmentSection,
} from './parseCCDAPlanOfTreatmentSection';

/** What a document gives, or the ones picked out of it. */
export type CCDASections = HTMLCollectionOf<HTMLElement> | HTMLElement[];

export function parseCCDA(
  raw: string,
  forceRawStringResponse = false,
): Partial<Record<CCDAStructureDefinitionKeys2_1, string | JSX.Element>> {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(raw, 'text/xml');
  const sections = xmlDoc.getElementsByTagName('section');
  const parsedDoc: Partial<
    Record<CCDAStructureDefinitionKeys2_1, string | JSX.Element>
  > = {};

  const allSections = [...(sections as unknown as HTMLElement[])];
  // Sections that already have a heading of their own to appear under.
  const everyId = new Set(Object.values(CCDAStructureDefinition2_1).flat());
  const shown = new Set(
    allSections.filter((section) =>
      ownTemplateIds(section).some((id) => everyId.has(id)),
    ),
  );

  for (const [key, val] of Object.entries(CCDAStructureDefinition2_1)) {
    const k = key as CCDAStructureDefinitionKeys2_1;
    if (forceRawStringResponse) {
      parsedDoc[k] = parseCCDASection(sections, val);
    } else {
      // Only the sections that are this one. The parsers below match any id
      // found inside a section, so a list of problems came up again under
      // Encounters, whose entries hold problems too.
      const mine = sectionsFor(allSections, val, shown);
      switch (k) {
        case 'VITAL_SIGNS_SECTION':
          try {
            parsedDoc[k] = parseCCDAVitalsSection(mine, val) as JSX.Element;
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        case 'RESULTS_SECTION':
          try {
            const listComponents = parseCCDAResultsSection(mine, val);
            if (listComponents) {
              parsedDoc[k] = (
                <DisplayCCDAResultsSection listComponents={listComponents} />
              );
            }
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        case 'HISTORY_OF_PRESENT_ILLNESS_SECTION':
          try {
            parsedDoc[k] = parseCCDAHPISection(mine, val) as JSX.Element;
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        case 'SOCIAL_HISTORY_SECTION':
          try {
            const socialData = parseCCDASocialHistorySection(mine, val);
            if (socialData) {
              parsedDoc[k] = (
                <DisplayCCDASocialHistorySection
                  data={socialData.data}
                  uniqueDates={socialData.uniqueDates}
                />
              );
            }
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        case 'ASSESSMENT_SECTION':
          try {
            const assData = parseCCDAAssesmentSection(mine, val);
            if (assData) {
              parsedDoc[k] = <DisplayCCDAAssesmentSection data={assData} />;
            }
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        case 'CARE_TEAMS_SECTION':
          try {
            const careTeamData = parseCCDACareTeamSection(mine, val);
            if (careTeamData) {
              parsedDoc[k] = <DisplayCCDACareTeamSection data={careTeamData} />;
            }
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        case 'ENCOUNTERS_SECTION':
          try {
            const encData = parseCCDAEncounterSection(mine, val);
            if (encData) {
              parsedDoc[k] = <DisplayCCDAEncounterSection data={encData} />;
            }
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        case 'PLAN_OF_TREATMENT_SECTION':
          try {
            const planOfTreatment = parseCCDAPlanOfTreatmentSection(mine, val);
            if (planOfTreatment) {
              parsedDoc[k] = (
                <DisplayCCDAPlanOfTreatmentSection data={planOfTreatment} />
              );
            }
          } catch (e) {
            console.error(e);
            parsedDoc[k] = parseCCDASection(mine, val);
          }
          break;
        default:
          parsedDoc[k] = sectionTexts(mine);
          break;
      }
      // Nothing a parser could read is still something the document says.
      parsedDoc[k] ||= sectionTexts(mine);
      if (typeof parsedDoc[k] === 'string') {
        mine.forEach((section) => shown.add(section));
      }
    }
  }

  return parsedDoc;
}

export function parseCCDARaw(
  raw: string,
): Partial<Record<CCDAStructureDefinitionKeys2_1, string>> {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(raw, 'text/xml');
  const sections = xmlDoc.getElementsByTagName('section');
  const parsedDoc: Partial<Record<CCDAStructureDefinitionKeys2_1, string>> = {};

  for (const [key, val] of Object.entries(CCDAStructureDefinition2_1)) {
    const k = key as CCDAStructureDefinitionKeys2_1;
    const result = parseCCDASection(sections, val);
    parsedDoc[k] = result;
  }
  return parsedDoc;
}

export function parseDateString(d: string) {
  let format = '';
  switch (d.length) {
    case 8:
      format = 'yyyyMMdd';
      break;
    case 13:
      format = 'yyyyMMddxx';
      break;
    case 10:
      format = 'yyyyMMddHH';
      break;
    case 15:
      format = 'yyyyMMddHHxx';
      break;
    case 12:
      format = 'yyyyMMddHHmm';
      break;
    case 17:
      format = 'yyyyMMddHHmmxx';
      break;
    case 14:
      format = 'yyyyMMddHHmmss';
      break;
    case 19:
      format = 'yyyyMMddHHmmssxx';
      break;
    default:
      throw new Error('Invalid date format');
  }
  const date = parse(d, format, new Date());
  // A day with no time is not midnight.
  return d.length === 8 ? date.toLocaleDateString() : date.toLocaleString();
}

export function getMatchingSections(
  sections: CCDASections,
  id: string[] | string,
) {
  return [...(sections as unknown as HTMLElement[])]?.filter((s) =>
    [...s.getElementsByTagName('templateId')].some((templateId) => {
      const root = templateId.getAttribute('root') || '';
      return Array.isArray(id) ? id.includes(root) : root === id;
    }),
  );
}

/** The ids a section gives itself, not those of the entries inside it. */
function ownTemplateIds(section: HTMLElement): string[] {
  return [...section.children]
    .filter((child) => child.localName === 'templateId')
    .map((child) => child.getAttribute('root') || '');
}

/**
 * The sections that *are* `id`, going by the id a section gives itself.
 *
 * Matching on any id found inside a section listed one Problems table again
 * under Problem Observation, Problem Status, Problem Concern Act and so on, up
 * to six times. A section that gives no id we know still appears, once, under
 * the first of its entries that we do.
 */
function sectionsFor(
  sections: HTMLElement[],
  id: string[],
  shown: Set<HTMLElement>,
): HTMLElement[] {
  return getMatchingSections(sections, id).filter(
    (section) =>
      ownTemplateIds(section).some((own) => id.includes(own)) ||
      !shown.has(section),
  );
}

/** Two sections of one kind are both shown; only the first used to be. */
function sectionTexts(sections: HTMLElement[]): string | undefined {
  const texts = sections
    .map((section) => section.getElementsByTagName('text')?.[0]?.innerHTML)
    .filter(Boolean);
  return [...new Set(texts)].join('<hr />') || undefined;
}

export function parseCCDASection(
  sections: CCDASections,
  id: string[] | string,
) {
  const matchingSections = getMatchingSections(sections, id);

  try {
    const res = [...(matchingSections as unknown as HTMLElement[])];
    const text = res?.map((x) => x.getElementsByTagName('text')?.[0])?.[0]
      ?.innerHTML;

    return text;
  } catch (e) {
    const res = [...(matchingSections as unknown as HTMLElement[])];

    return res
      ?.map((x) => x.innerHTML)
      .flat()
      .join();
  }
}
