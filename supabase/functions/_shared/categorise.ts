// Categorisation, shared by the app and the sync job.
// Order (first match wins):
//   1. the user's own rules (learned when they recategorise)
//   2. the card's shop type code (merchant category code), when it names a clear kind of shop
//   3. Endute's enrichment category, mapped to ours
//   4. built-in UK merchant keywords (for anything Endute couldn't label)
//   5. the card's shop type code again, for the broad ranges (any retail shop is Shopping), else 'other'

export type CategoryId = string;

export interface Rule {
  /** Lower-case text matched against merchant name, counterparty and description. */
  match: string;
  category_id: CategoryId;
}

export interface CategorisableTxn {
  description: string;
  counterparty?: string | null;
  merchant_name?: string | null;
  enrichment_category?: string | null;
  merchant_category_code?: string | null;
  amount: number;
}

// Starter list of common UK merchants and keywords (guess; extend as you go).
const MERCHANT_KEYWORDS: Record<CategoryId, string[]> = {
  // Car comes first so "Tesco Petrol" lands here, not in Groceries.
  car: [
    'petrol', 'diesel', 'fuel', 'filling station', 'shell', 'bp ', 'esso', 'texaco', 'jet ', 'gulf',
    'murco', 'car insurance', 'motor insurance', 'vehicle insurance', 'hastings direct', 'esure',
    'swiftcover', 'elephant insurance', 'the aa', 'aa breakdown', 'rac ', 'green flag', 'mot ',
    'halfords', 'kwik fit', 'kwik-fit', 'national tyres', 'ats euromaster', 'euro car parts',
    'car wash', 'dvla', 'vehicle tax', 'road tax', 'congestion charge', 'ulez', 'dart charge',
    'parking', 'ringgo', 'paybyphone', 'justpark', 'ncp ', 'q-park', 'pod point', 'bp pulse',
    'ionity', 'instavolt', 'gridserve', 'osprey charging', 'char.gy',
  ],
  groceries: [
    'tesco', 'sainsbury', 'asda', 'morrisons', 'aldi', 'lidl', 'waitrose', 'co-op', 'coop',
    'iceland', 'm&s food', 'marks & spencer food', 'ocado', 'farmfoods', 'spar', 'costcutter',
    'booths', 'one stop', 'nisa', 'whole foods',
  ],
  eating_out: [
    'mcdonald', 'kfc', 'burger king', 'nando', 'greggs', 'pret', 'costa', 'starbucks',
    'caffe nero', 'deliveroo', 'just eat', 'uber eats', 'wagamama', 'pizza', 'domino',
    'subway', 'five guys', 'leon', 'itsu', 'wasabi', 'franco manca', 'dishoom', 'pub',
    'restaurant', 'cafe', 'coffee', 'tortilla', 'chipotle', 'gail',
  ],
  transport: [
    'tfl', 'transport for london', 'uber', 'bolt', 'trainline', 'national rail', 'lner',
    'avanti', 'gwr', 'southern', 'thameslink', 'northern', 'scotrail', 'stagecoach',
    'first bus', 'arriva', 'national express', 'megabus', 'addison lee', 'lime', 'santander cycles',
  ],
  bills: [
    'council tax', 'british gas', 'octopus', 'edf', 'eon', 'e.on', 'ovo', 'scottish power',
    'thames water', 'severn trent', 'united utilities', 'anglian water', 'water', 'bt ',
    'virgin media', 'sky ', 'plusnet', 'talktalk', 'hyperoptic', 'ee ', 'vodafone', 'o2',
    'three', 'giffgaff', 'tv licence', 'rent', 'mortgage', 'insurance', 'aviva', 'direct line',
    'admiral',
  ],
  subscriptions: [
    'netflix', 'spotify', 'disney', 'amazon prime', 'prime video', 'apple.com/bill', 'apple music',
    'icloud', 'youtube', 'google one', 'now tv', 'nowtv', 'audible', 'xbox', 'playstation',
    'nintendo', 'patreon', 'chatgpt', 'openai', 'claude', 'adobe', 'microsoft', 'dropbox',
    'duolingo', 'gym', 'puregym', 'the gym group', 'better leisure',
  ],
  // Savings and investments are set aside, not spent. Keywords are for the common UK apps and platforms.
  investments: [
    'vanguard', 'trading 212', 'trading212', 'freetrade', 'moneybox', 'nutmeg', 'hargreaves lansdown',
    'interactive investor', 'ii.co.uk', 'aj bell', 'coinbase', 'etoro', 'scottish widows',
    'stocks & shares', 'stocks and shares', 'pension', 'lifetime isa',
  ],
  savings: ['savings', 'savings pot', 'cash isa', 'premium bonds', 'ns&i', 'plum savings'],
  entertainment: [
    'cinema', 'odeon', 'vue', 'cineworld', 'picturehouse', 'ticketmaster', 'see tickets',
    'eventbrite', 'dice.fm', 'steam', 'bowling', 'theatre', 'museum', 'axs',
  ],
  health: [
    'boots', 'superdrug', 'lloyds pharmacy', 'pharmacy', 'chemist', 'dentist', 'dental',
    'optician', 'specsavers', 'vision express', 'nhs', 'bupa', 'physio', 'holland & barrett',
  ],
  shopping: [
    'amazon', 'amzn', 'argos', 'john lewis', 'currys', 'ikea', 'primark', 'zara', 'h&m',
    'asos', 'next ', 'uniqlo', 'tk maxx', 'ebay', 'etsy', 'apple store', 'jd sports',
    'sports direct', 'b&q', 'wickes', 'screwfix', 'wilko', 'the range', 'shein', 'vinted',
  ],
};

// Endute enrichment categories look like "Food & Dining > Groceries".
// Match the full path first, then the part after ">", then the part before.
const ENRICHMENT_MAP: Record<string, CategoryId> = {
  // Full paths and sub-categories
  'food & dining > groceries': 'groceries',
  groceries: 'groceries',
  supermarkets: 'groceries',
  'subscriptions > fitness & sports': 'subscriptions',
  'health & fitness > gym': 'subscriptions',
  'savings & investments': 'investments',
  investments: 'investments',
  investment: 'investments',
  pensions: 'investments',
  savings: 'savings',
  pharmacy: 'health',
  'council tax': 'bills',
  // Top-level groups
  'food & dining': 'eating_out',
  'food & drink': 'eating_out',
  restaurants: 'eating_out',
  'restaurants & dining out': 'eating_out',
  'coffee shops': 'eating_out',
  'takeaway / fast food': 'eating_out',
  transportation: 'transport',
  transport: 'transport',
  travel: 'transport',
  fuel: 'car',
  'gas & fuel': 'car',
  petrol: 'car',
  parking: 'car',
  car: 'car',
  auto: 'car',
  automotive: 'car',
  vehicle: 'car',
  'car insurance': 'car',
  'auto insurance': 'car',
  'motor insurance': 'car',
  'car maintenance': 'car',
  'auto service': 'car',
  'service & parts': 'car',
  'ev charging': 'car',
  'auto & transport': 'transport',
  'bills & utilities': 'bills',
  bills: 'bills',
  utilities: 'bills',
  taxes: 'bills',
  insurance: 'bills',
  housing: 'bills',
  'rent & mortgage': 'bills',
  subscriptions: 'subscriptions',
  entertainment: 'entertainment',
  leisure: 'entertainment',
  health: 'health',
  'health & fitness': 'health',
  'health & beauty': 'health',
  'personal care': 'health',
  shopping: 'shopping',
  'home & garden': 'shopping',
  retail: 'shopping',
  clothing: 'shopping',
};

export function fromEnrichment(category: string | null | undefined): CategoryId | null {
  if (!category) return null;
  const full = category.toLowerCase().replace(/\s+/g, ' ').trim();
  const parts = full.split('>').map((p) => p.trim());
  const child = parts[parts.length - 1];
  const parent = parts[0];
  return ENRICHMENT_MAP[full] ?? ENRICHMENT_MAP[child] ?? ENRICHMENT_MAP[parent] ?? null;
}

// Shop type codes (merchant category codes, ISO 18245): four digits the card network gives every shop.
// Banks only fill them in for card payments, so they are often missing; the sort then carries on to the
// later steps. Clear codes are trusted ahead of Endute's category and the keywords: the shop's own
// code is more reliable than a guess from its name ("Uber Eats" is takeaway, not a taxi).
const MCC_CLEAR: Record<CategoryId, Array<number | [number, number]>> = {
  groceries: [5411, 5422, 5451, 5499],
  eating_out: [5462, [5811, 5814]],
  // Fuel, EV charging, parking, tolls, garages, tyres, parts, car wash and breakdown services.
  car: [5532, 5533, 5541, 5542, 5552, 7523, 7531, 7538, 7542, 7549, 4784],
  // Taxis, trains, buses, car hire and other getting-around services.
  transport: [[4111, 4112], 4121, 4131, 4789, 7512],
  // Only unambiguous bill codes. Insurance (6300) is left to the broad step so car insurance can still reach Car.
  bills: [4814, 4900, 9311],
  health: [5912, [8011, 8099]],
  entertainment: [7832, 7922, 7929, [7932, 7933], [7991, 7994], 7996, 7998, 7999],
  subscriptions: [7997],
};

// Codes that only hint at a group, used after the keywords have had their say.
const MCC_BROAD: Record<CategoryId, Array<number | [number, number]>> = {
  bills: [6300],
  shopping: [[5200, 5261], [5300, 5999]],
};

function inTable(table: Record<CategoryId, Array<number | [number, number]>>, n: number): CategoryId | null {
  for (const [cat, items] of Object.entries(table)) {
    if (items.some((i) => (Array.isArray(i) ? n >= i[0] && n <= i[1] : n === i))) return cat;
  }
  return null;
}

/** The shop type code as a number, or null when it is missing or not a four-digit code. */
function parseMCC(mcc: string | null | undefined): number | null {
  const s = (mcc ?? '').trim();
  return /^\d{4}$/.test(s) ? Number(s) : null;
}

export function fromMCC(mcc: string | null | undefined): CategoryId | null {
  const n = parseMCC(mcc);
  return n === null ? null : inTable(MCC_CLEAR, n);
}

function fromMCCBroad(mcc: string | null | undefined): CategoryId | null {
  const n = parseMCC(mcc);
  return n === null ? null : inTable(MCC_BROAD, n);
}

export function haystack(t: CategorisableTxn): string {
  return [t.merchant_name, t.counterparty, t.description].filter(Boolean).join(' ').toLowerCase();
}

/** Text to save as a rule when the user recategorises this transaction. */
export function ruleKeyFor(t: CategorisableTxn): string {
  const base = (t.merchant_name || t.counterparty || t.description || '').toLowerCase().trim();
  // Drop trailing reference numbers and card noise so the rule matches next time.
  return base.replace(/\s+\d[\d\s*/-]*$/, '').replace(/\s+/g, ' ').slice(0, 40);
}

/** True when `word` appears in `text` starting at a word boundary, so "tfl" no longer matches inside "netflix". */
function startsWord(text: string, word: string): boolean {
  for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + 1)) {
    if (i === 0 || !/[a-z0-9]/.test(text[i - 1])) return true;
  }
  return false;
}

export function categorise(
  t: CategorisableTxn,
  rules: Rule[],
  knownCategoryIds: Set<CategoryId>,
): CategoryId {
  const id = pick(t, rules, knownCategoryIds);
  // If Car was deleted (or isn't there yet), petrol and the like go back to Transport.
  return id === 'car' && !knownCategoryIds.has('car') ? 'transport' : id;
}

function pick(t: CategorisableTxn, rules: Rule[], knownCategoryIds: Set<CategoryId>): CategoryId {
  const text = haystack(t);

  // 1. The user's own rules, longest match first so specific rules beat general ones.
  const sorted = [...rules].sort((a, b) => b.match.length - a.match.length);
  for (const r of sorted) {
    if (r.match && text.includes(r.match) && knownCategoryIds.has(r.category_id)) return r.category_id;
  }

  // Money in is never spending; it is shown for information only.
  if (t.amount > 0) return 'income';

  // 2. The shop type code, when it names a clear kind of shop.
  const clear = fromMCC(t.merchant_category_code);
  if (clear) return clear;

  // 3. Endute's own category, when it maps to one of ours.
  const e = fromEnrichment(t.enrichment_category);
  if (e) return e;

  // 4. Built-in merchant keywords.
  for (const [cat, words] of Object.entries(MERCHANT_KEYWORDS)) {
    if (words.some((w) => startsWord(text, w))) return cat;
  }

  // 5. The shop type code again, for broad ranges such as "any shop is Shopping".
  return fromMCCBroad(t.merchant_category_code) ?? 'other';
}
