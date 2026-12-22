/** @jest-environment jsdom */
import { CCDAStructureDefinition2_1 } from '../CCDAStructureDefinitionKeys2_1';
import { parseCCDA } from './parseCCDA';

const [problems] = CCDAStructureDefinition2_1.PROBLEM_SECTION;
const [observation] = CCDAStructureDefinition2_1.PROBLEM_OBSERVATION;

const section = (own: string, text: string, inner = observation) =>
  `<section>${own ? `<templateId root="${own}"/>` : ''}<text>${text}</text><entry><observation><templateId root="${inner}"/></observation></entry></section>`;
const texts = (...sections: string[]) =>
  Object.entries(
    parseCCDA(`<ClinicalDocument>${sections.join('')}</ClinicalDocument>`),
  ).filter(([, value]) => typeof value === 'string');

describe('C-CDA sections', () => {
  it('shows a section once, not again for the entries inside it', () => {
    expect(texts(section(problems, 'Asthma'))).toEqual([
      ['PROBLEM_SECTION', 'Asthma'],
    ]);
  });

  it('shows both sections of one kind', () => {
    const [[, value]] = texts(
      section(problems, 'Asthma'),
      section(problems, 'Old fracture'),
    );
    expect(value).toContain('Asthma');
    expect(value).toContain('Old fracture');
  });

  it('still shows a section that gives no id of its own', () => {
    expect(texts(section('', 'Eczema')).map(([, value]) => value)).toEqual([
      'Eczema',
    ]);
  });
});
