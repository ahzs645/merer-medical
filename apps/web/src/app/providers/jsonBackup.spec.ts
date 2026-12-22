import {
  cleanupTestDatabase,
  createTestDatabase,
} from '../../test-utils/createTestDatabase';
import { createTestClinicalDocument } from '../../test-utils/clinicalDocumentTestData';
import { handleJSONDataImport, readJsonBackup } from './RxDbProvider';

describe('restoring a JSON backup', () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeEach(async () => {
    db = await createTestDatabase();
    await db.clinical_documents.insert(createTestClinicalDocument());
  });
  afterEach(() => cleanupTestDatabase(db));

  const records = async () =>
    (await db.clinical_documents.find().exec()).length;

  it.each([
    ['the FHIR export', '{"resourceType":"Bundle","entry":[]}', /FHIR file/],
    ['some other JSON', '{"hello":1}', /not a Mere backup/],
    ['a list', '[1,2]', /not a Mere backup/],
    ['text', 'hello', /not valid JSON/],
    ['an empty file', '', /not valid JSON/],
    [
      'unknown tables',
      '{"collections":[{"name":"other","docs":[]}]}',
      /not a Mere backup/,
    ],
  ])(
    'turns away %s without touching anything',
    async (_name, file, message) => {
      await expect(handleJSONDataImport(file, db)).rejects.toThrow(message);
      expect(await records()).toBe(1);
    },
  );

  it('puts the records back when a real-looking backup fails half-way', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation();
    const backup = JSON.stringify({
      collections: [
        { name: 'clinical_documents', schemaHash: 'older', docs: [] },
      ],
    });
    await expect(handleJSONDataImport(backup, db)).rejects.toThrow(
      /records were left as they were/,
    );
    expect(await records()).toBe(1);
    error.mockRestore();
  });

  it('still restores its own backup', async () => {
    const backup = JSON.stringify(await db.exportJSON());
    expect(readJsonBackup(backup).collections.length).toBeGreaterThan(0);
    await db.clinical_documents.find().remove();
    await expect(handleJSONDataImport(backup, db)).resolves.toMatch(
      /successfully imported/,
    );
    expect(await records()).toBe(1);
  });
});
