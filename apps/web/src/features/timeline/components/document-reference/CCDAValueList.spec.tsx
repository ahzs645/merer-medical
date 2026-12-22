/** @jest-environment jsdom */
import { render, screen } from '@testing-library/react';

import { CCDAValueRow, withUnit } from './CCDAValueList';
import { CCDAStructureDefinition2_1 } from './CCDAStructureDefinitionKeys2_1';
import { parseCCDAVitalsSection } from './parseCCDA/parseCCDAVitalsSection';

const [vitals] = CCDAStructureDefinition2_1.VITAL_SIGNS_SECTION;

const reading = (date: string, value: string) =>
  `<entry><organizer><component><observation><code code="8302-2" codeSystem="2.16.840.1.113883.6.1" displayName="Height"/><effectiveTime value="${date}"/><value value="${value}" unit="cm"/></observation></component></organizer></entry>`;

describe('values from a hospital document', () => {
  it('keeps the number apart from its unit', () => {
    expect(withUnit('123', '10+3/ul')).toBe('123 x10E3/ul');
    expect(withUnit('6.7', '10*3/uL')).toBe('6.7 x10E3/uL');
    expect(withUnit('145', 'mm[Hg]')).toBe('145 mmHg');
    expect(withUnit('None', null)).toBe('None');
  });

  it('says a value is outside its range in words, not only in red', () => {
    render(<CCDAValueRow title="PLT" value="123" outOfRange />);
    expect(screen.getByText('Outside range')).toBeTruthy();
  });

  it('keeps every reading of a vital sign, under the day it was taken', () => {
    const document = new DOMParser().parseFromString(
      `<section><templateId root="${vitals}"/>${reading('19991114', '177')}${reading('20000407', '178')}</section>`,
      'text/xml',
    );
    const { container } = render(
      <>
        {parseCCDAVitalsSection(
          document.getElementsByTagName('section'),
          vitals,
        )}
      </>,
    );

    const text = container.textContent || '';
    expect(text).toContain('177 cm');
    expect(text.indexOf('178 cm')).toBeLessThan(text.indexOf('177 cm'));
    expect(text).not.toContain('12:00:00');
  });
});
