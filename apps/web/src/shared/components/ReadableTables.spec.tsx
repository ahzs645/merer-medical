import { render, screen } from '@testing-library/react';
import parse from 'html-react-parser';

import { ReadableTables } from './ReadableTables';

const medications = `<table><thead><tr><th>Medication</th><th>Directions</th><th>Status</th><th>Indications</th></tr></thead>
<tbody><tr><td>Proventil</td><td>2 puffs</td><td>Active</td><td></td></tr></tbody></table>`;

function show(html: string, width: number) {
  jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
  render(<ReadableTables>{parse(html)}</ReadableTables>);
  return document.querySelector('table') as HTMLTableElement;
}

afterEach(() => jest.restoreAllMocks());

describe('ReadableTables', () => {
  it('puts each heading beside its own value when the table is too narrow', () => {
    const table = show(medications, 300);

    expect(table.hasAttribute('data-stacked')).toBe(true);
    const cells = screen.getAllByRole('cell');
    expect(cells.map((cell) => cell.getAttribute('data-label'))).toEqual([
      'Medication',
      'Directions',
      'Status',
      'Indications',
    ]);
    // A blank is part of what the document says.
    expect(cells[3].hasAttribute('data-empty')).toBe(true);
    expect(cells[2].hasAttribute('data-empty')).toBe(false);
  });

  it('leaves a table that fits alone', () => {
    expect(show(medications, 700).hasAttribute('data-stacked')).toBe(false);
  });

  it.each([
    [
      'merged cells',
      medications.replace('<td>Active</td><td></td>', '<td colspan="2">x</td>'),
    ],
    ['uneven rows', medications.replace('<td></td>', '')],
    [
      'two heading rows',
      medications.replace(
        '<thead>',
        '<thead><tr><th>a</th><th>b</th><th>c</th><th>d</th></tr>',
      ),
    ],
    ['no headings', medications.replace(/<thead>.*<\/thead>/, '')],
    ['a heading without a name', medications.replace('>Status<', '><')],
  ])('does not guess which heading a value belongs to: %s', (_, html) => {
    expect(show(html, 300).hasAttribute('data-stacked')).toBe(false);
  });
});
