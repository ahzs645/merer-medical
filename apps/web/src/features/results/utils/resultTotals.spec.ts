import { ResultGroup, ResultSummary, ResultType } from '../types';
import {
  filterResultGroups,
  resultTotals,
  type ResultFilter,
} from './resultTotals';

function result(type: ResultType, abnormal = false): ResultSummary {
  return {
    id: `${type}-${Math.round(abnormal ? 1 : 0)}-${type}`,
    detailId: 'detail',
    title: type,
    type,
    abnormal,
  } as ResultSummary;
}

function group(results: ResultSummary[]): ResultGroup {
  return { id: 'g', title: 'g', results } as ResultGroup;
}

describe('resultTotals', () => {
  it('accounts for every result across the two labelled tiles', () => {
    // One of each member of the union, including the two the old pair of
    // filters dropped on the floor.
    const groups = [
      group([result('lab'), result('lab'), result('imaging')]),
      group([
        result('diagnostic-report'),
        result('document'),
        result('procedure'),
        result('other'),
      ]),
    ];

    const totals = resultTotals(groups);

    expect(totals.total).toBe(7);
    expect(totals.labs).toBe(2);
    expect(totals.everythingElse).toBe(5);
    expect(totals.labs + totals.everythingElse).toBe(totals.total);
  });

  it('keeps adding up when the union grows a member nobody filtered for', () => {
    const groups = [
      group([result('lab'), 'a-type-added-later' as unknown as ResultSummary]),
    ];
    const totals = resultTotals(groups);
    expect(totals.labs + totals.everythingElse).toBe(totals.total);
  });

  it('counts anything flagged, whatever type it is', () => {
    const totals = resultTotals([
      group([
        result('lab', true),
        result('imaging', true),
        result('procedure'),
      ]),
    ]);
    expect(totals.attention).toBe(2);
  });

  it('reports zeroes for an empty library rather than throwing', () => {
    expect(resultTotals([])).toEqual({
      total: 0,
      labs: 0,
      everythingElse: 0,
      attention: 0,
    });
  });
});

describe('filterResultGroups', () => {
  const groups = [
    {
      id: 'a',
      title: 'Blood count',
      results: [
        { type: 'lab', title: 'WBC', abnormal: true, value: '12 10*9/L' },
        { type: 'lab', title: 'Platelets', abnormal: false },
      ],
    },
    {
      id: 'b',
      title: 'Chest X-ray',
      results: [{ type: 'imaging', title: 'Chest X-ray', abnormal: false }],
    },
  ] as unknown as ResultGroup[];
  const titles = (query: string, filter: ResultFilter) =>
    filterResultGroups(groups, query, filter).flatMap((group) =>
      group.results.map((result) => result.title),
    );

  it('keeps only what a chip names, and drops the groups it empties', () => {
    expect(titles('', 'attention')).toEqual(['WBC']);
    expect(titles('', 'labs')).toEqual(['WBC', 'Platelets']);
    expect(titles('', 'other')).toEqual(['Chest X-ray']);
    expect(filterResultGroups(groups, '', 'other')).toHaveLength(1);
  });

  it('searches the name, the order it belongs to and the value', () => {
    expect(titles('chest ray', 'all')).toEqual(['Chest X-ray']);
    expect(titles('blood', 'attention')).toEqual(['WBC']);
    expect(titles('12', 'all')).toEqual(['WBC']);
  });
});
