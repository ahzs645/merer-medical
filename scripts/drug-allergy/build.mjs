/**
 * Builds the data behind the medication-allergy check:
 *
 *   node scripts/drug-allergy/build.mjs [cache-dir]
 *
 * writes apps/web/src/assets/drug-allergy/drug-allergy.json. Downloads are kept
 * in the cache directory, so a second run only does what is missing. The app
 * itself never contacts any of these services; it reads the finished file.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAMILIES, RELATED, SUBSTANCES, WIDER_TERMS } from './families.mjs';
import { ALIASES, NOT_MEDICINES, ORDINARY_WORDS, VEHICLES } from './names.mjs';

const RXNORM = 'https://download.nlm.nih.gov/rxnorm/';
const RXNAV = 'https://rxnav.nlm.nih.gov/REST';
const DPD = 'https://health-products.canada.ca/api/drug';
const OPENFDA = 'https://api.fda.gov/drug/label.json';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const outFile = join(
  root,
  'apps/web/src/assets/drug-allergy/drug-allergy.json',
);
const cache = process.argv[2] ?? join(tmpdir(), 'drug-allergy-cache');
mkdirSync(cache, { recursive: true });

/** Must stay the same as `normalizeDrugText` in the app; a spec compares them. */
export const normalize = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

async function download(url, file) {
  const path = join(cache, file);
  if (existsSync(path)) return path;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url);
      // openFDA answers "no matches" with 404.
      if (!response.ok && response.status !== 404) {
        throw new Error(`${response.status} ${url}`);
      }
      writeFileSync(path, Buffer.from(await response.arrayBuffer()));
      return path;
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((done) => setTimeout(done, attempt * 1500));
    }
  }
}
const json = async (url, file) =>
  JSON.parse(readFileSync(await download(url, file), 'utf8'));

/** Runs `work` over `items`, a few at a time. */
async function pool(items, size, work) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index], index);
      }
    }),
  );
  return results;
}

/* ---- 1. RxNorm: ingredient names, their synonyms, and US brand names ---- */
const { version } = await json(`${RXNAV}/version.json`, 'version.json');
const [day, month, year] = version.split('-');
const monthNumber =
  `${'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(month) / 3 + 1}`.padStart(
    2,
    '0',
  );
const zip = await download(
  `${RXNORM}RxNorm_full_prescribe_${monthNumber}${day}${year}.zip`,
  'rxnorm.zip',
);
const table = (name) =>
  execFileSync('unzip', ['-p', zip, `rrf/${name}.RRF`], {
    maxBuffer: 1 << 30,
  })
    .toString('utf8')
    .split('\n')
    .map((line) => line.split('|'));

const ingredientName = new Map();
const brandName = new Map();
const preciseName = new Map();
const synonyms = [];
for (const row of table('RXNCONSO')) {
  const [rxcui, source, type, text] = [row[0], row[11], row[12], row[14]];
  if (source === 'RXNORM' && type === 'IN') ingredientName.set(rxcui, text);
  if (source === 'RXNORM' && type === 'BN') brandName.set(rxcui, text);
  if (source === 'RXNORM' && type === 'PIN') preciseName.set(rxcui, text);
  if (['SY', 'TMSY', 'PSN', 'SU'].includes(type)) synonyms.push([rxcui, text]);
}
// The download only covers drugs sold in the US; this list has the rest.
const everywhere = await json(
  `${RXNAV}/allconcepts.json?tty=IN`,
  'ingredients.json',
);
for (const { rxcui, name } of everywhere.minConceptGroup.minConcept) {
  if (!ingredientName.has(rxcui)) ingredientName.set(rxcui, name);
}
const brandOf = [];
const preciseOf = [];
for (const [to, , , , from, , , relation] of table('RXNREL')) {
  if (
    relation === 'has_tradename' &&
    brandName.has(to) &&
    ingredientName.has(from)
  )
    brandOf.push([to, from]);
  if (
    relation === 'tradename_of' &&
    brandName.has(from) &&
    ingredientName.has(to)
  )
    brandOf.push([from, to]);
  if (relation === 'form_of' && preciseName.has(from) && ingredientName.has(to))
    preciseOf.push([from, to]);
  if (
    relation === 'has_form' &&
    preciseName.has(to) &&
    ingredientName.has(from)
  )
    preciseOf.push([to, from]);
}

/* ---- 2. Classes: FDA pharmacologic classes and MED-RT chemistry ---- */
const classes = (
  await json(`${RXNAV}/rxclass/allClasses.json?classTypes=EPC`, 'epc.json')
).rxclassMinConceptList.rxclassMinConcept;
const members = async (id, source, relation) =>
  (
    (
      await json(
        `${RXNAV}/rxclass/classMembers.json?classId=${id}&relaSource=${source}&rela=${relation}&ttys=IN+PIN&trans=0`,
        `class-${source}-${id}.json`,
      )
    ).drugMemberGroup?.drugMember ?? []
  ).map(({ minConcept }) => minConcept);
const epcMembers = new Map();
await pool(classes, 8, async ({ classId, className }) => {
  epcMembers.set(classId, {
    className,
    drugs: await members(classId, 'DAILYMED', 'has_epc'),
  });
});

/* ---- 3. Health Canada: Canadian brand names ---- */
const [products, actives, statuses, therapeutic] = await Promise.all([
  json(`${DPD}/drugproduct/?lang=en&type=json`, 'dpd-products.json'),
  json(`${DPD}/activeingredient/?lang=en&type=json`, 'dpd-ingredients.json'),
  json(`${DPD}/status/?lang=en&type=json`, 'dpd-status.json'),
  json(`${DPD}/therapeuticclass/?lang=en&type=json`, 'dpd-classes.json'),
]);

/* ---- 4. The list of drugs the check knows ---- */
const byName = new Map();
/** Precise forms ("amoxicillin anhydrous") count as their ingredient. */
const baseOf = new Map(
  preciseOf.map(([precise, base]) => [
    normalize(preciseName.get(precise)),
    normalize(ingredientName.get(base)),
  ]),
);
for (const text of ingredientName.values()) byName.set(normalize(text), text);
const known = new Map();
const wanted = new Set();
const drugKey = (text) => {
  const key = normalize(text);
  if (ALIASES[key] && typeof ALIASES[key] === 'string')
    return normalize(ALIASES[key]);
  if (byName.has(key)) return key;
  if (baseOf.has(key)) return baseOf.get(key);
  return undefined;
};
const banned = new Set(NOT_MEDICINES.map(normalize));
const want = (key) => {
  if (
    key &&
    !banned.has(key) &&
    !/allergenic extract|\b(hair|dander|feathers?|pollen|venom|mites?)\b/.test(
      key,
    )
  )
    wanted.add(key);
  return key;
};
for (const { className, drugs } of epcMembers.values()) {
  if (/allergen/i.test(className)) continue;
  for (const { name } of drugs) want(drugKey(name));
}

const synonymKeys = new Map();
for (const [rxcui, text] of synonyms) {
  const base =
    ingredientName.get(rxcui) ??
    (preciseName.has(rxcui)
      ? baseOf.get(normalize(preciseName.get(rxcui)))
      : undefined);
  if (base) synonymKeys.set(normalize(text), normalize(base));
}
const SALTS =
  /\b(sodium|potassium|calcium|magnesium|hydrochloride|dihydrochloride|hydrobromide|hydrochlorothiazide)\b/;
/** "AMOXICILLIN (AMOXICILLIN TRIHYDRATE)" → amoxicillin. */
function canadianIngredient(text) {
  const outside = normalize(text.replace(/\([^)]*\)/g, ' '));
  const words = outside.split(' ');
  for (let length = words.length; length > 0; length -= 1) {
    const key = words.slice(0, length).join(' ');
    const found = drugKey(key) ?? synonymKeys.get(key);
    // "CALCIUM CARBONATE" may shorten to nothing shorter than a real salt name.
    if (found && !(length < words.length && SALTS.test(key))) return found;
  }
  return undefined;
}
const cancelledBeforeSale = new Set(
  statuses.filter((s) => s.external_status_code === 3).map((s) => s.drug_code),
);
// Allergy-test extracts, sunscreens, soaps and toothpaste: not on a medication
// list, and named after ordinary things ("apple", "sun", "face").
const skippedProducts = new Set(
  therapeutic
    .filter((c) => /^(V01|V07|D02|D08|A01)/.test(c.tc_atc_number ?? ''))
    .map((c) => c.drug_code),
);
const classified = new Set(
  therapeutic
    .filter((c) => /^[A-S]/.test(c.tc_atc_number ?? ''))
    .map((c) => c.drug_code),
);
const ingredientsOf = new Map();
for (const { drug_code: code, ingredient_name: text } of actives) {
  if (!ingredientsOf.has(code)) ingredientsOf.set(code, new Set());
  ingredientsOf.get(code).add(text);
}
const canadianBrands = [];
const unmatched = new Map();
for (const product of products) {
  const code = product.drug_code;
  if (product.class_name !== 'Human' || cancelledBeforeSale.has(code)) continue;
  if (skippedProducts.has(code) || !classified.has(code)) continue;
  const names = [...(ingredientsOf.get(code) ?? [])];
  const keys = names.map(canadianIngredient);
  names.forEach((name, i) => {
    if (!keys[i]) unmatched.set(name, (unmatched.get(name) ?? 0) + 1);
  });
  // Multivitamins and the like: naming dozens of ingredients helps nobody.
  if (keys.length === 0 || keys.length > 6 || keys.some((key) => !key))
    continue;
  keys.forEach(want);
  canadianBrands.push([product.brand_name, new Set(keys)]);
}

/* ---- 5. Families ---- */
const chem = new Map();
await pool([...new Set(FAMILIES.flatMap((f) => f.chem))], 5, async (id) => {
  chem.set(id, await members(id, 'MEDRT', 'has_ingredient'));
});
const mustKnow = (text, where) => {
  const key = drugKey(text) ?? synonymKeys.get(normalize(text));
  if (!key) throw new Error(`"${text}" (${where}) is not an RxNorm ingredient`);
  return want(key);
};
for (const [alias, target] of Object.entries(ALIASES)) {
  [target].flat().forEach((name) => mustKnow(name, `alias ${alias}`));
}
const familyMembers = new Map();
for (const family of FAMILIES) {
  const excluded = new Set((family.exclude ?? []).map(normalize));
  const keys = new Set();
  const from = [
    ...family.epc.flatMap((id) => {
      if (!epcMembers.has(id)) throw new Error(`No FDA class ${id}`);
      return epcMembers.get(id).drugs;
    }),
    ...family.chem.flatMap((id) => chem.get(id)),
  ];
  for (const { name } of from) {
    const key = drugKey(name);
    if (!key || excluded.has(key) || (family.keep && !family.keep.test(key)))
      continue;
    keys.add(want(key));
  }
  for (const name of family.add ?? []) {
    if (!drugKey(name) && !synonymKeys.has(normalize(name))) {
      console.warn(
        `  ${family.id}: no RxNorm ingredient called "${name}", left out`,
      );
      continue;
    }
    keys.add(mustKnow(name, family.id));
  }
  if (keys.size === 0) throw new Error(`${family.id} has no members`);
  familyMembers.set(family.id, keys);
}
const familyIds = new Set(FAMILIES.map((f) => f.id));
const substanceIds = new Set(SUBSTANCES.map((s) => s.id));
for (const { from, to } of RELATED) {
  for (const end of [from, to]) {
    if (!familyIds.has(end) && !substanceIds.has(end)) mustKnow(end, 'RELATED');
  }
}

/* ---- 6. Labels: each claim must be found in a current FDA label ---- */
const SECTIONS = [
  'contraindications',
  'boxed_warning',
  'warnings_and_cautions',
  'warnings',
  'precautions',
  'general_precautions',
  'do_not_use',
  'ask_doctor',
  'spl_patient_package_insert',
];
const labels = [];
const labelIndex = new Map();
const missing = [];
async function cite([drug, pattern]) {
  const search = encodeURIComponent(`openfda.generic_name:"${drug}"`);
  const slug = normalize(drug).replace(/ /g, '-');
  const { results = [] } = await json(
    `${OPENFDA}?search=${search}&limit=40`,
    `label-${slug}.json`,
  );
  results.sort((a, b) => b.effective_time.localeCompare(a.effective_time));
  const single = results.filter(
    (r) => (r.openfda.substance_name ?? []).length <= 1,
  );
  for (const section of SECTIONS) {
    for (const result of [...single, ...results]) {
      const text = (result[section] ?? []).join(' ').replace(/\s+/g, ' ');
      const match = pattern.exec(text);
      if (!match) continue;
      return {
        drug,
        setId: result.set_id,
        date: result.effective_time.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3'),
        quote: sentence(text, match.index, match.index + match[0].length),
      };
    }
  }
  missing.push(`${drug} ${pattern}`);
  return undefined;
}
/** The sentence around a match, cut at words when a label runs on. */
function sentence(text, from, to) {
  const before = text.slice(0, from);
  const starts = [
    ...before.matchAll(
      /(?:\s\( ?\d+(?:\.\d+)* ?\)\s*(?:\d[\d.]* )?|[.!?:•●]\s+|\)\s*[.;]?\s+(?=[A-Z])|\]\s*[.;]?\s+)/g,
    ),
  ];
  let start = starts.length ? starts.at(-1).index + starts.at(-1)[0].length : 0;
  if (from - start > 200) start = text.indexOf(' ', from - 160) + 1;
  const after = /[.!?•●](\s|$)|\s\[ ?see|\s\( ?\d+(\.\d+)* ?[,)]/i.exec(
    text.slice(to),
  );
  let end = after
    ? to + after.index + (after[0].startsWith('.') ? 1 : 0)
    : text.length;
  if (end - to > 200) end = text.lastIndexOf(' ', to + 160);
  // Leave out the section heading in front of it.
  const heading =
    /^(\d[\d.]* )?(CONTRAINDICATIONS|WARNINGS AND PRECAUTIONS|WARNINGS|PRECAUTIONS):? /.exec(
      text.slice(start),
    );
  if (heading && start + heading[0].length <= from) start += heading[0].length;
  const cutStart =
    start > 0 && !heading && !/[.!?:•●)\]]\s*$/.test(text.slice(0, start));
  const cutEnd = end < text.length && text[end - 1] !== '.';
  return `${cutStart ? '…' : ''}${text.slice(start, end).trim()}${cutEnd ? '…' : ''}`;
}
async function labelFor(label) {
  const key = `${label[0]} ${label[1]}`;
  if (!labelIndex.has(key)) {
    labelIndex.set(
      key,
      cite(label).then((found) => {
        if (!found) return -1;
        const same = labels.findIndex(
          (l) => l.setId === found.setId && l.quote === found.quote,
        );
        return same >= 0 ? same : labels.push(found) - 1;
      }),
    );
  }
  return labelIndex.get(key);
}
await pool(
  [
    ...FAMILIES.filter((f) => f.siblings).map((f) => f.siblings),
    ...RELATED.map((r) => r.label),
  ],
  5,
  labelFor,
);
if (missing.length) {
  throw new Error(`No label says this any more:\n  ${missing.join('\n  ')}`);
}

/* ---- 7. Names ---- */
const drugs = [...wanted].filter((key) => byName.has(key)).sort();
const number = new Map(drugs.map((key, index) => [key, index]));
/** name → sets of drugs seen under it */
const seen = new Map();
const addName = (text, keys) => {
  const name = normalize(text);
  const ids = [...keys].map((key) => number.get(key));
  if (name.length < 3 || ids.some((id) => id === undefined) || ids.length === 0)
    return;
  if (!seen.has(name)) seen.set(name, []);
  seen.get(name).push(new Set(ids));
};
for (const key of drugs) seen.set(key, [new Set([number.get(key)])]);
const isIngredient = new Set(drugs);
const addUnlessIngredient = (text, keys) => {
  if (!isIngredient.has(normalize(text))) addName(text, keys);
};
for (const [text, base] of synonymKeys) {
  // Ten-word chemical names never appear on a medication list.
  if (text.split(' ').length <= 4 && !text.includes(base))
    addUnlessIngredient(text, [base]);
}
for (const [text, base] of baseOf) {
  if (text.split(' ').length <= 4 && !text.includes(base))
    addUnlessIngredient(text, [base]);
}
const usBrands = new Map();
for (const [brand, ingredient] of brandOf) {
  if (!usBrands.has(brand)) usBrands.set(brand, new Set());
  usBrands.get(brand).add(normalize(ingredientName.get(ingredient)));
}
for (const [brand, keys] of usBrands)
  addUnlessIngredient(brandName.get(brand), keys);

const TRAILING =
  /^(\d+.*|mcg|mg|ml|g|gm|iu|unit|units|usp|bp|std|tab|tabs|tablet|tablets|cap|caps|capsule|capsules|inj|injection|injectable|liq|liquid|sol|soln|solution|sus|susp|suspension|oral|pws|powder|syr|syrup|cream|crm|ont|oint|ointment|lot|lotion|gel|sup|supp|suppositories|suppository|im|iv|sc|sr|er|xr|la|cr|ec|ds|f|hfa|pf|p|per|vial|drops|dps|aem|amp|elixir|elx|srt|srd|ect|film|coated|delayed|extended|release|for|aerosol|inhaler|and|with|w|v|in|of|no)$/;
for (const [text, keys] of canadianBrands) {
  const full = normalize(text).split(' ');
  let end = full.findIndex((word, index) => index > 0 && /^\d/.test(word));
  if (end === -1) end = full.length;
  while (end > 1 && TRAILING.test(full[end - 1])) end -= 1;
  const short = full.slice(0, end);
  if (short.length > 5) continue;
  addUnlessIngredient(short.join(' '), keys);
  // Keeps "Robaxacet-8" (with codeine) apart from "Robaxacet".
  const next = full[end];
  if (next && /^\d$/.test(next))
    addUnlessIngredient([...short, next].join(' '), keys);
}
for (const [alias, target] of Object.entries(ALIASES)) {
  const keys = [target].flat().map((name) => mustKnow(name, `alias ${alias}`));
  if (keys.some((key) => !number.has(key))) throw new Error(`alias ${alias}`);
  seen.set(normalize(alias), [new Set(keys.map((key) => number.get(key)))]);
}

const ordinary = new Set(ORDINARY_WORDS);
const vehicles = new Set(VEHICLES.map((name) => number.get(normalize(name))));
const names = {};
const varies = {};
const pack = (list) =>
  list.length === 1 ? list[0] : list.sort((a, b) => a - b);
for (const [name, sets] of [...seen].sort(([a], [b]) => (a < b ? -1 : 1))) {
  // "222" is a brand, but it is also a strength.
  if (ordinary.has(name) || /^[\d ]+$/.test(name)) continue;
  if (!/[a-z0-9]{3}|\d/.test(name)) continue;
  // Products sharing a name but not a recipe: `names` has what they all
  // contain, `varies` what only some do ("Excedrin" usually has aspirin, but
  // not every one).
  const shared = [...sets[0]].filter((id) => sets.every((set) => set.has(id)));
  const partial = [...new Set(sets.flatMap((set) => [...set]))].filter(
    (id) => !shared.includes(id) && !vehicles.has(id),
  );
  if (partial.length > 0 && partial.length <= 6) varies[name] = pack(partial);
  if (shared.length > 0) names[name] = pack(shared);
}

/* ---- 8. Write ---- */
const ids = (keys) =>
  [...keys].map((key) => number.get(key)).sort((a, b) => a - b);
const end = (id) =>
  familyIds.has(id)
    ? { family: id }
    : substanceIds.has(id)
      ? { substance: id }
      : { drug: number.get(drugKey(id) ?? synonymKeys.get(normalize(id))) };
const terms = { ...WIDER_TERMS };
for (const { id, terms: list, alsoMeans = [] } of [
  ...FAMILIES,
  ...SUBSTANCES,
]) {
  for (const term of list) {
    if (normalize(term) !== term)
      throw new Error(`Write "${term}" as "${normalize(term)}"`);
    terms[term] = [id, ...alsoMeans];
  }
}
const data = {
  built: new Date().toISOString().slice(0, 10),
  rxnorm: version,
  drugs: drugs.map((key) => byName.get(key)),
  names,
  varies,
  terms,
  families: await Promise.all(
    FAMILIES.map(async (family) => ({
      id: family.id,
      members: ids(familyMembers.get(family.id)),
      ...(family.siblings ? { label: await labelFor(family.siblings) } : {}),
    })),
  ),
  related: await Promise.all(
    RELATED.map(async (rule) => ({
      from: end(rule.from),
      to: end(rule.to),
      label: await labelFor(rule.label),
      ...(rule.onlyNamed ? { onlyNamed: rule.onlyNamed } : {}),
    })),
  ),
  labels,
};
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(data)}\n`);
writeFileSync(
  join(cache, 'report.json'),
  JSON.stringify(
    {
      unmatched: [...unmatched].sort((a, b) => b[1] - a[1]),
      families: Object.fromEntries(
        [...familyMembers].map(([id, keys]) => [id, [...keys]]),
      ),
      labels,
    },
    null,
    1,
  ),
);
console.log(
  `${drugs.length} drugs, ${Object.keys(names).length} names, ${labels.length} labels, ${(JSON.stringify(data).length / 1024).toFixed(0)} KB; ${Object.keys(varies).length} names that vary by product`,
);
