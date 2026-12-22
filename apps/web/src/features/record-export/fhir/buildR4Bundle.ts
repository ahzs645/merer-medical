import { ClinicalDocument } from '../../../models/clinical-document/ClinicalDocument.type';
import { UserDocument } from '../../../models/user-document/UserDocument.type';
import { normalizeGender } from '../../../shared/utils/administrativeGender';
import { birthDay } from '../../../shared/utils/birthday';
import { getFhirResource } from '../../../shared/utils/fhirResource';
import { Loose, clean, instant, isObject, list } from './r4Values';
import { stableUuid } from './stableUuid';
import { toR4Resource } from './toR4Resource';

type Row = {
  doc: ClinicalDocument;
  resource: Loose;
  /** Where the record came from: the sender's URL, or this app's own id. */
  source: string;
  url: string;
};

const isFile = (doc: ClinicalDocument) =>
  typeof doc.data_record.raw === 'string';

/** Records that arrived undated are stored under the start of 1970. */
function recordedDate(doc: ClinicalDocument): string | undefined {
  const date = doc.metadata?.date;
  return date?.startsWith('1970-01-01T00:00:00') ? undefined : date;
}

function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

/** A stored file (plain text, or a base64 data URL) as a FHIR Attachment. */
function toAttachment(doc: ClinicalDocument): Loose {
  const raw = String(doc.data_record.raw || '');
  const comma = raw.indexOf(',');
  const header = raw.startsWith('data:') ? raw.slice(5, comma) : undefined;
  const isBase64 = header?.endsWith(';base64');
  const type =
    header?.split(';')[0] ||
    doc.data_record.content_type ||
    'application/octet-stream';
  return {
    contentType: type.split(';')[0],
    data: raw && (isBase64 ? raw.slice(comma + 1) : encodeBase64(raw)),
    title: doc.metadata?.display_name,
  };
}

/** Points every reference at an entry in this bundle, or at its real URL. */
function relink(
  value: unknown,
  resolve: (reference: string) => string | undefined,
): unknown {
  if (Array.isArray(value)) return value.map((item) => relink(item, resolve));
  if (!isObject(value)) return value;
  const linked: Loose = Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, relink(item, resolve)]),
  );
  const { reference } = linked;
  if (typeof reference === 'string' && !/^(urn:|#)/.test(reference)) {
    const target = resolve(reference);
    if (target) {
      linked['reference'] = target;
    } else {
      // Nothing to follow: keep it as words instead of a dead link.
      delete linked['reference'];
      linked['display'] ||= reference;
    }
  }
  return linked;
}

function profilePatient(user: UserDocument, url: string, rows: Row[]): Loose {
  return clean({
    resourceType: 'Patient',
    id: url.slice('urn:uuid:'.length),
    name: [{ family: user.last_name, given: list(user.first_name) }],
    gender: normalizeGender(user.gender),
    birthDate: birthDay(user.birthday),
    link: rows
      .filter((row) => row.resource['resourceType'] === 'Patient')
      .map((row) => ({ other: { reference: row.url }, type: 'seealso' })),
  });
}

/**
 * Every record of one person as an R4 collection Bundle: a Patient built from
 * the profile, each record converted to R4 and linked to it, and stored files
 * placed inside the DocumentReference they belong to.
 *
 * Ids are derived from the stored ones, so exporting twice gives the same
 * bundle and the receiving system can recognise what it already has.
 */
export function buildR4Bundle(
  docs: ClinicalDocument[],
  user: UserDocument,
  now = new Date(),
) {
  const taken = new Set<string>();
  const urlFor = (key: string) => {
    let id = stableUuid(key);
    for (let copy = 2; taken.has(id); copy++) id = stableUuid(`${key}#${copy}`);
    taken.add(id);
    return `urn:uuid:${id}`;
  };

  const patientUrl = urlFor(`user:${user.id}`);
  const files = new Map(
    docs.filter(isFile).map((doc) => [doc.metadata?.id || doc.id, doc]),
  );
  const placed = new Set<string>();

  const rows: Row[] = docs
    .filter((doc) => !isFile(doc))
    .map((doc) => {
      const raw = doc.data_record.raw as Loose | undefined;
      return {
        doc,
        resource: getFhirResource<Loose>(doc),
        source: String(list(raw?.['fullUrl'])[0] || doc.metadata?.id || ''),
        url: urlFor(doc.id),
      };
    })
    .filter((row) => row.resource['resourceType']);

  // The ways one record may name another: its URL, or Type/id within a source.
  const targets = new Map<string, string>();
  for (const { doc, resource, source, url } of rows) {
    if (resource['resourceType'] === 'Patient') continue;
    const local = `${resource['resourceType']}/${resource['id']}`;
    for (const key of [
      source,
      doc.metadata?.id,
      `${doc.connection_record_id}|${local}`,
    ]) {
      if (key) targets.set(key, url);
    }
  }

  const resolver = (row: Row) => (reference: string) => {
    if (/(^|\/)Patient\//.test(reference)) return patientUrl;
    const local = reference.split('/').slice(-2).join('/');
    const inBundle =
      targets.get(reference) ??
      targets.get(`${row.doc.connection_record_id}|${local}`);
    if (inBundle) return inBundle;
    if (/^https?:/.test(reference)) return reference;
    const server = /^https?:.*\/(?=[A-Z][A-Za-z]+\/[^/]+$)/.exec(
      row.source,
    )?.[0];
    return server && /^[A-Z][A-Za-z]+\/[A-Za-z0-9.-]{1,64}$/.test(reference)
      ? server + reference
      : undefined;
  };

  const placeFiles = (resource: Loose, doc: ClinicalDocument) => {
    for (const content of list(resource['content'])) {
      const url = content.attachment?.url;
      const file = files.get(url);
      if (!file) continue;
      placed.add(url);
      const {
        url: _url,
        hash: _hash,
        size: _size,
        ...kept
      } = content.attachment;
      content.attachment = clean({
        ...kept,
        ...toAttachment(file),
        title: kept.title || toAttachment(file)['title'],
      });
    }
    if (!list(resource['content']).length) {
      resource['content'] = [
        { attachment: { title: doc.metadata?.display_name || 'No file' } },
      ];
    }
  };

  const entries = rows.map((row) => {
    const { doc, source, url } = row;
    const converted = toR4Resource(row.resource, patientUrl, {
      manual: /^(manual:|libre\|)/.test(source),
      date: recordedDate(doc),
    });
    if (converted['contained']) {
      converted['contained'] = converted['contained'].map((inner: Loose) => {
        const {
          text: _text,
          meta: _meta,
          ...kept
        } = toR4Resource(inner, patientUrl, { manual: false });
        return { ...kept, id: inner['id'] };
      });
    }
    if (converted['resourceType'] === 'DocumentReference') {
      placeFiles(converted, doc);
    }
    // A profile claim describes the original, not this converted copy.
    const { profile: _profile, ...meta } = converted['meta'] ?? {};
    if (/^(https?:|urn:)/.test(source)) meta.source = source;
    const {
      resourceType,
      id: _id,
      meta: _meta,
      ...rest
    } = relink(converted, resolver(row)) as Loose;
    return {
      fullUrl: url,
      resource: {
        resourceType,
        id: url.slice('urn:uuid:'.length),
        ...(Object.keys(meta).length ? { meta } : {}),
        ...rest,
      } as Loose,
    };
  });

  const looseFiles = [...files]
    .filter(([id]) => !placed.has(id))
    .map(([, doc]) => {
      const url = urlFor(doc.id);
      return {
        fullUrl: url,
        resource: clean({
          resourceType: 'DocumentReference',
          id: url.slice('urn:uuid:'.length),
          status: 'current',
          type: { text: doc.metadata?.display_name || 'Document' },
          subject: { reference: patientUrl },
          date: instant(recordedDate(doc)),
          content: [{ attachment: toAttachment(doc) }],
        }) as Loose,
      };
    });

  return {
    resourceType: 'Bundle',
    meta: { tag: [{ system: 'https://meremedical.co', code: 'mere-export' }] },
    type: 'collection',
    timestamp: now.toISOString(),
    entry: [
      { fullUrl: patientUrl, resource: profilePatient(user, patientUrl, rows) },
      ...entries,
      ...looseFiles,
    ],
  };
}
