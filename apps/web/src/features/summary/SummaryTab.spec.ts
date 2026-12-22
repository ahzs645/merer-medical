import { RxDatabase } from 'rxdb';

import { DatabaseCollections } from '../../app/providers/DatabaseCollections';
import {
  cleanupTestDatabase,
  createTestDatabase,
} from '../../test-utils/createTestDatabase';
import {
  DEFAULT_CARD_ORDER,
  fetchAllergy,
  fetchMedications,
} from './SummaryTab';

const record = (id: string, resource_type: string, date?: string) => ({
  id: `connection|user|${id}`,
  user_id: 'user',
  connection_record_id: 'connection',
  data_record: {
    raw: { resource: { code: { text: id } } },
    format: 'FHIR.R4',
    content_type: 'application/json',
    resource_type,
    version_history: [],
  },
  metadata: { id, display_name: id, ...(date ? { date } : {}) },
});

describe('Summary', () => {
  let db: RxDatabase<DatabaseCollections>;

  beforeEach(async () => {
    db = await createTestDatabase();
  });
  afterEach(() => cleanupTestDatabase(db));

  it('starts with allergies, then medications', () => {
    const order = [...(DEFAULT_CARD_ORDER || [])].sort(
      (a, b) => a.order - b.order,
    );
    expect(order.slice(0, 2).map((card) => card.type)).toEqual([
      'allergies',
      'medications',
    ]);
    expect(order).toHaveLength(6);
  });

  it.each([
    ['allergyintolerance', fetchAllergy],
    ['medicationstatement', fetchMedications],
  ] as const)('keeps a record sent without a date: %s', async (type, fetch) => {
    for (const doc of [
      record('Undated', type),
      record('Older', type, '2014-01-01T00:00:00.000Z'),
      record('Newer', type, '2024-01-01T00:00:00.000Z'),
    ]) {
      await db.clinical_documents.insert(doc as never);
    }

    const found = await fetch(db, 'user');
    expect(found.map((doc) => doc.get('metadata.display_name'))).toEqual([
      'Newer',
      'Older',
      'Undated',
    ]);
  });
});
