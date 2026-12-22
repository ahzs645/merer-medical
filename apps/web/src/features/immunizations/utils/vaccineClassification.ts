import type { VaccineGroup } from '@mere/immunization-forecast';

/** What a dose protects against, in the groups the app lists and counts. */
export type VaccineKey =
  | Exclude<VaccineGroup, 'unknown'>
  | 'dtap'
  | 'polio'
  | 'hib'
  | 'rotavirus'
  | 'rsv'
  | 'meningococcal-b'
  | 'cholera'
  | 'typhoid'
  | 'yellow-fever'
  | 'japanese-encephalitis'
  | 'rabies'
  | 'mpox'
  | 'bcg'
  /** Not a vaccine we know: keyed by its own name so two never merge. */
  | `other:${string}`;

/**
 * CVX (CDC vaccine administered) codes, the coding nearly every portal sends.
 * A combination vaccine is listed under everything it contains: a DTaP-IPV-Hib
 * dose is a polio dose and a Hib dose as well.
 */
const CVX_BY_KEY: Record<Exclude<VaccineKey, `other:${string}`>, string> = {
  'covid-19':
    '207 208 210 211 212 213 217 218 219 221 225 226 227 228 229 230 300 301 302 308 309 310 311 312 313 334 500 501 502 503 504 505 506 507 508 509 510 511 512 513 514 515 516 517 518 519 520 521',
  influenza:
    '15 16 88 111 135 140 141 144 149 150 151 153 155 158 161 166 168 171 185 186 194 197 200 201 202 205 231 320 331 337',
  'tdap-td': '09 35 112 113 115 138 139 142 196',
  dtap: '01 20 22 28 50 102 106 107 110 120 130 132 146 170 195 198',
  polio: '02 10 89 110 120 130 132 146 170 178 179 182 195 324',
  hib: '17 22 46 47 48 49 50 51 102 120 132 146 148 170 198',
  'hepatitis-b': '08 42 43 44 45 51 102 104 110 132 146 189 193 198 220',
  'hepatitis-a': '31 52 83 84 85 104 193',
  mmr: '03 04 05 06 07 38 94',
  varicella: '21 94',
  hpv: '62 118 137 165',
  zoster: '121 187 188',
  pneumococcal: '33 100 109 133 152 177 215 216 327',
  meningococcal: '32 103 108 114 136 147 148 167 203 316 328',
  'meningococcal-b': '162 163 164 316 328',
  rotavirus: '74 116 119 122',
  rsv: '303 304 305 306 307 314 315 326',
  cholera: '26 172 173 174',
  typhoid: '25 41 53 91 101 190',
  'yellow-fever': '37 183 184',
  'japanese-encephalitis': '39 129 134',
  rabies: '18 40 90 175 176',
  mpox: '75 105 206 325',
  bcg: '19',
};

const KEYS_BY_CVX = new Map<string, VaccineKey[]>();
for (const [key, codes] of Object.entries(CVX_BY_KEY)) {
  for (const code of codes.split(' ')) {
    KEYS_BY_CVX.set(code, [
      ...(KEYS_BY_CVX.get(code) ?? []),
      key as VaccineKey,
    ]);
  }
}

/** Brands and spellings, for records that carry only a name. */
const NAME_MATCHERS: Array<[VaccineKey, RegExp]> = [
  ['covid-19', /covid|sars[- ]?cov|comirnaty|spikevax|nova-?vax|nuvaxovid/],
  [
    'influenza',
    /\binfluenzae?\b|\bflu\b|fluzone|flulaval|fluarix|fluad\b|flucelvax|flumist|flublok|afluria|fluviral/,
  ],
  [
    'dtap',
    /dtap|\bdtp|\bdt\b|daptacel|infanrix|pediarix|pentacel|pediacel|vaxelis|hexaxim|kinrix|quadracel/,
  ],
  ['tdap-td', /tdap|\btd\b|boostrix|adacel|tenivac/],
  [
    'polio',
    /polio|\bipv|ipv\b|\bopv\b|\bipol\b|imovax polio|pediarix|pentacel|pediacel|vaxelis|hexaxim|infanrix[- ]hexa|kinrix|quadracel/,
  ],
  [
    'hib',
    /ha?emophilus|\bhib\b|acthib|pedvax|hiberix|comvax|pentacel|pediacel|vaxelis|hexaxim|infanrix[- ]hexa/,
  ],
  [
    'hepatitis-b',
    /hep(atitis)?[- ]?b\b|hep(atitis)? ?a ?(and|&|\/|-|\+) ?b\b|\bhbv\b|engerix|recombivax|heplisav|prehevbrio|twinrix|comvax|pediarix|vaxelis|hexaxim|infanrix[- ]hexa/,
  ],
  ['hepatitis-a', /hep(atitis)?[- ]?a\b|\bhav\b|havrix|vaqta|avaxim|twinrix/],
  ['mmr', /\bmmrv?\b|m-m-r|measles|mumps|rubella|priorix|proquad/],
  ['varicella', /varicella|chicken ?pox|varivax|varilrix|\bmmrv\b|proquad/],
  ['hpv', /\bhpv|papilloma|gardasil|cervarix/],
  ['zoster', /zoster|shingrix|zostavax|shingles/],
  [
    'pneumococcal',
    /pneumococ|pneumovax|prevnar|vaxneuvance|capvaxive|synflorix|\bpcv|\bppsv|\bpneu-/,
  ],
  [
    'meningococcal-b',
    /bexsero|trumenba|penbraya|penmenvy|\bmen-?b\b|mening\w* (sero)?(group |type )?b\b/,
  ],
  [
    'meningococcal',
    /mening|menactra|menveo|menquadfi|nimenrix|penbraya|penmenvy|men-?acwy|\bmcv-?4|\bmpsv-?4|\bmen-?c\b|\bmen-c-/,
  ],
  ['rotavirus', /rotavirus|\brota\b|rotateq|rotarix|\brv[15]\b/],
  ['rsv', /\brsv|respiratory syncytial|arexvy|abrysvo|beyfortus|nirsevimab/],
  ['cholera', /cholera|dukoral|vaxchora/],
  ['typhoid', /typhoid|typhim|vivotif/],
  ['yellow-fever', /yellow fever|yf-vax|stamaril/],
  ['japanese-encephalitis', /japanese enc|ixiaro/],
  ['rabies', /rabies|imovax rabies|rabavert/],
  ['mpox', /\bmpox|monkeypox|smallpox|jynneos|imvamune/],
  ['bcg', /\bbcg\b/],
];

function keysFromName(name: string): VaccineKey[] {
  // "Haemophilus influenzae" is a bacterium with "influenza" in its name; a
  // Hib dose read as a flu shot is what cleared the yearly flu reminder.
  const text = name
    .toLowerCase()
    .replace(/(ha?emophilus|\bh\.?) ?influenzae?( type b)?/g, 'haemophilus');
  const found = new Set(
    NAME_MATCHERS.filter(([, matcher]) => matcher.test(text)).map(
      ([key]) => key,
    ),
  );

  // Written out in full, the childhood and the booster product name the same
  // three diseases; only the booster says "reduced", and leads with tetanus.
  if (
    !found.has('dtap') &&
    !found.has('tdap-td') &&
    /tetan|diphth|pertussis/.test(text)
  ) {
    const childhood =
      /diphth.*pertussis/.test(text) &&
      !/reduced/.test(text) &&
      !/^\W*tetan/.test(text);
    found.add(childhood ? 'dtap' : 'tdap-td');
  }
  // The 2009 pandemic vaccine is not a seasonal flu shot.
  if (/h1n1/.test(text) && !/h3n2/.test(text)) found.delete('influenza');
  // "Varicella-zoster" names one virus and two vaccines.
  if (found.has('varicella') && found.has('zoster')) {
    found.delete(
      /shingrix|zostavax|shingles/.test(text) ? 'varicella' : 'zoster',
    );
  }
  // "Meningococcal B" is not a dose of the ACWY vaccine.
  if (
    found.has('meningococcal-b') &&
    !/acwy|abcwy|penbraya|penmenvy/.test(text)
  ) {
    found.delete('meningococcal');
  }
  return [...found];
}

type VaccineCoding = { system?: string; code?: string; display?: string };

/**
 * Everything one dose protects against. The CVX code decides when there is one
 * we know; the wording is the fallback, because names repeat words across
 * unrelated vaccines and codes don't. Always returns at least one key.
 */
export function classifyVaccine({
  name,
  codings = [],
}: {
  name: string;
  codings?: VaccineCoding[];
}): VaccineKey[] {
  for (const { system, code } of codings) {
    if (!code || !/cvx|2\.16\.840\.1\.113883\.12\.292/i.test(system ?? '')) {
      continue;
    }
    const keys = KEYS_BY_CVX.get(code.trim().padStart(2, '0'));
    if (keys) return keys;
  }

  const fromName = keysFromName(name);
  if (fromName.length > 0) return fromName;
  const fromDisplay = keysFromName(
    codings.map((coding) => coding.display ?? '').join(' '),
  );
  if (fromDisplay.length > 0) return fromDisplay;
  return [`other:${name.trim().toLowerCase()}`];
}

/**
 * The name the forecast package files each group under. It classifies by
 * matching words in a name, so it is handed one unambiguous word instead of
 * the record's own text. Childhood DTaP is left out: it does not stand in for
 * the adult booster the package forecasts.
 */
const FORECAST_NAMES: Partial<Record<VaccineKey, string>> = {
  'covid-19': 'covid',
  influenza: 'influenza',
  'tdap-td': 'tdap',
  hpv: 'hpv',
  zoster: 'zoster',
  mmr: 'mmr',
  'hepatitis-a': 'hepatitis a',
  'hepatitis-b': 'hepatitis b',
  pneumococcal: 'pneumococcal',
  meningococcal: 'meningococcal',
  varicella: 'varicella',
};

export function forecastVaccineNames(keys: VaccineKey[]): string[] {
  return keys
    .map((key) => FORECAST_NAMES[key])
    .filter((name): name is string => Boolean(name));
}
