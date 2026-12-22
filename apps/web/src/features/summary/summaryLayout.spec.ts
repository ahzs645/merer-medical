import { RxDatabase } from 'rxdb';

import { DatabaseCollections } from '../../app/providers/DatabaseCollections';
import {
  cleanupTestDatabase,
  createTestDatabase,
} from '../../test-utils/createTestDatabase';
import {
  completeLayout,
  DEFAULT_CARD_ORDER,
  readSummaryLayout,
  saveSummaryLayout,
} from './summaryLayout';

const types = (cards: { type: string }[]) => cards.map((card) => card.type);
const hide = (type: string, cards = DEFAULT_CARD_ORDER) =>
  cards.map((card) =>
    card.type === type ? { ...card, is_visible: false } : card,
  );

describe('Summary layout', () => {
  let db: RxDatabase<DatabaseCollections>;

  beforeEach(async () => {
    db = await createTestDatabase();
  });
  afterEach(() => cleanupTestDatabase(db));

  const savedRows = () => db.summary_page_preferences.find().exec();

  it('starts with allergies, then medications', async () => {
    const layout = await readSummaryLayout(db, 'user');
    expect(types(layout).slice(0, 2)).toEqual(['allergies', 'medications']);
    expect(layout).toHaveLength(6);
  });

  it('remembers the order and what is hidden, for that person only', async () => {
    const reversed = [...hide('conditions')]
      .reverse()
      .map((card, index) => ({ ...card, order: index + 1 }));
    await saveSummaryLayout(db, 'user', reversed);

    expect(await readSummaryLayout(db, 'user')).toEqual(reversed);
    expect(await readSummaryLayout(db, 'other')).toEqual(DEFAULT_CARD_ORDER);
  });

  it('leaves bookmarked labs alone', async () => {
    await db.summary_page_preferences.insert({
      id: 'one',
      user_id: 'user',
      pinned_labs: ['lab'],
    });
    await saveSummaryLayout(db, 'user', hide('pinned'));

    const rows = await savedRows();
    expect(rows).toHaveLength(1);
    expect(rows[0].get('pinned_labs')).toEqual(['lab']);
  });

  it('keeps the last of several quick changes, in one row', async () => {
    void saveSummaryLayout(db, 'user', hide('conditions'));
    void saveSummaryLayout(db, 'user', hide('careplans'));
    await saveSummaryLayout(db, 'user', hide('pinned'));

    expect(await savedRows()).toHaveLength(1);
    expect(await readSummaryLayout(db, 'user')).toEqual(hide('pinned'));
  });

  it('drops cards that no longer exist and adds ones it does not mention', () => {
    const layout = completeLayout([
      { type: 'recommendations' as never, order: 0, is_visible: true },
      { type: 'conditions', order: 2, is_visible: false },
      { type: 'medications', order: 1, is_visible: true },
    ]);
    expect(types(layout)).toEqual([
      'medications',
      'conditions',
      'allergies',
      'pinned',
      'immunizations',
      'careplans',
    ]);
    expect(layout[1].is_visible).toBe(false);
  });
});
