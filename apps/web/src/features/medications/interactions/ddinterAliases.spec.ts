import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { DDINTER_NAMES } from './ddinterAliases';
import {
  matchDdinterRecordsForTest,
  parseDdinterCsvForTest,
} from './ddinterStore';

const folder = join(__dirname, '../../../assets/ddinter');
const records = readdirSync(folder)
  .filter((file) => file.endsWith('.csv'))
  .flatMap((file) =>
    parseDdinterCsvForTest(readFileSync(join(folder, file), 'utf8')),
  );
const known = new Set(
  records.flatMap((record) => [record.normalizedA, record.normalizedB]),
);

describe('everyday drug names, against the bundled interaction list', () => {
  it('point at names the list really uses', () => {
    const missing = Object.entries(DDINTER_NAMES).filter(([, names]) =>
      names.some((name) => !known.has(name)),
    );
    expect(missing).toEqual([]);
  });

  it('finds warfarin with aspirin, and nothing else in that pair', () => {
    const found = matchDdinterRecordsForTest(records, [
      'Warfarin 5 mg',
      'Aspirin 81 mg',
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      severity: 'major',
      medications: ['Warfarin 5 mg', 'Aspirin 81 mg'],
    });
  });
});
