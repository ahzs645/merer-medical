/** Names RxNorm does not list, or lists only for the US. */
export const ALIASES = {
  // International names
  paracetamol: 'acetaminophen',
  apap: 'acetaminophen',
  asa: 'aspirin',
  'acetylsalicylic acid': 'aspirin',
  salbutamol: 'albuterol',
  pethidine: 'meperidine',
  lignocaine: 'lidocaine',
  adrenaline: 'epinephrine',
  noradrenaline: 'norepinephrine',
  phenobarbitone: 'phenobarbital',
  frusemide: 'furosemide',
  furosemid: 'furosemide',
  bendrofluazide: 'bendroflumethiazide',
  chlortalidone: 'chlorthalidone',
  amoxycillin: 'amoxicillin',
  cefalexin: 'cephalexin',
  cefradine: 'cephradine',
  ciclosporin: 'cyclosporine',
  'co amoxiclav': ['amoxicillin', 'clavulanate'],
  'co trimoxazole': ['sulfamethoxazole', 'trimethoprim'],
  cotrimoxazole: ['sulfamethoxazole', 'trimethoprim'],
  'trimethoprim sulfa': ['sulfamethoxazole', 'trimethoprim'],
  'tmp smx': ['sulfamethoxazole', 'trimethoprim'],
  'smx tmp': ['sulfamethoxazole', 'trimethoprim'],
  'sulfamethoxazole tmp': ['sulfamethoxazole', 'trimethoprim'],
  'co codamol': ['acetaminophen', 'codeine'],
  sulphasalazine: 'sulfasalazine',
  sulphamethoxazole: 'sulfamethoxazole',
  sulphadiazine: 'sulfadiazine',
  'clavulanic acid': 'clavulanate',
  hctz: 'hydrochlorothiazide',
  hydrochlorothiazid: 'hydrochlorothiazide',
  '5 asa': 'mesalamine',
  mesalazine: 'mesalamine',
  'valproic acid': 'valproate',
  divalproex: 'valproate',
  nicotinamide: 'niacinamide',
  'nicotinic acid': 'niacin',
  'vitamin b1': 'thiamine',
  'vitamin b2': 'riboflavin',
  'vitamin b3': 'niacin',
  'vitamin b6': 'vitamin B6',
  hyoscine: 'scopolamine',
  'fusidic acid': 'fusidate',
  'tiaprofenic acid': 'tiaprofenate',
  'nalidixic acid': 'nalidixate',
  metamizole: 'dipyrone',
  // Written without the letter, or the way clinics write it
  'penicillin vk': 'penicillin V',
  'pen vk': 'penicillin V',
  'pen v': 'penicillin V',
  phenoxymethylpenicillin: 'penicillin V',
  benzylpenicillin: 'penicillin G',
  'pen g': 'penicillin G',
  'penicillin g benzathine': 'penicillin G',
  bicillin: 'penicillin G',
  flucloxacillin: 'floxacillin',
  tylenol: 'acetaminophen',
  aspro: 'aspirin',
  disprin: 'aspirin',
  nurofen: 'ibuprofen',
  microzide: 'hydrochlorothiazide',
  'ethinyl oestradiol': 'ethinyl estradiol',
  senna: 'sennosides, USP',
  hypericum: "St. John's wort extract",
  'st john s wort': "St. John's wort extract",
  'st johns wort': "St. John's wort extract",
  'folinic acid': 'leucovorin',
  colecalciferol: 'vitamin D3',
  cholecalciferol: 'vitamin D3',
  vicodin: ['acetaminophen', 'hydrocodone'],
  lortab: ['acetaminophen', 'hydrocodone'],
  novocaine: 'procaine',
  novocain: 'procaine',
  xylocaine: 'lidocaine',
  'baby aspirin': 'aspirin',
  'fish oil': 'fish oils',
  'omega 3': 'fish oils',
};

/** In drug-class data, but excipients, foods or tests rather than medicines. */
export const NOT_MEDICINES = [
  'lactose',
  'sucrose',
  'latex',
  'water',
  'gelatin',
  'starch',
  'talc',
  'ethanol',
  'nickel',
];

/** Brand names that are also everyday words, so say nothing on their own. */
export const ORDINARY_WORDS = `
acne active adidas alert allergy balance burn cal cold complete compound
conditioning diane dragon extra eye flex ice julie lemon maintain mask men
micro now option perform pro protect release relief repair rid sand select stud
travel omega onion cough laxative antiseptic antimicrobial antibiotic formula
formule daytime dialysis itch facial endure refresh
alu apl cleo ctp doss elm esme hops kelp muse mya oxy pea pear peg stom teva zap
teva sandoz apo pms novo mylan ratio jamp nra ran
`
  .trim()
  .split(/\s+/);

/** What a drug is dissolved in; the label lists it but nobody reacts to it. */
export const VEHICLES = [
  'glucose',
  'sodium chloride',
  'potassium chloride',
  'calcium chloride',
  'magnesium chloride',
  'lactate',
  'potassium phosphate',
  'citric acid',
  'sodium phosphate dibasic',
];
