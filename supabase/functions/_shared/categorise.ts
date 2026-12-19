// Categorisation, shared by the app and the sync job.
// Order (first match wins):
//   1. the user's own rules (learned when they recategorise)
//   2. built-in UK merchant keywords
//   3. Endute's enrichment category, mapped to ours
//   4. 'other'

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
    'first bus', 'arriva', 'national express', 'megabus', 'shell', 'bp ', 'esso', 'texaco',
    'jet ', 'parking', 'ringgo', 'paybyphone', 'dvla', 'addison lee', 'lime', 'santander cycles',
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

// Endute enrichment categories are free text; map the common ones (guess).
const ENRICHMENT_MAP: Record<string, CategoryId> = {
  groceries: 'groceries',
  supermarkets: 'groceries',
  'food & drink': 'eating_out',
  restaurants: 'eating_out',
  'eating out': 'eating_out',
  takeaway: 'eating_out',
  coffee: 'eating_out',
  transport: 'transport',
  travel: 'transport',
  fuel: 'transport',
  bills: 'bills',
  utilities: 'bills',
  housing: 'bills',
  insurance: 'bills',
  subscriptions: 'subscriptions',
  entertainment: 'entertainment',
  leisure: 'entertainment',
  health: 'health',
  'health & beauty': 'health',
  shopping: 'shopping',
  retail: 'shopping',
  clothing: 'shopping',
};

// A few merchant category codes (ISO 18245) as a last hint.
function fromMCC(mcc: string | null | undefined): CategoryId | null {
  if (!mcc) return null;
  const n = Number(mcc);
  if (n === 5411 || n === 5422 || n === 5499) return 'groceries';
  if (n >= 5811 && n <= 5814) return 'eating_out';
  if ((n >= 4111 && n <= 4131) || n === 4121 || n === 5541 || n === 5542 || n === 7523) return 'transport';
  if (n === 4900 || n === 4814 || n === 6300) return 'bills';
  if (n === 5912 || (n >= 8011 && n <= 8099)) return 'health';
  if (n === 7832 || n === 7922 || n === 7991 || n === 7996) return 'entertainment';
  if (n >= 5300 && n <= 5999) return 'shopping';
  return null;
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

export function categorise(
  t: CategorisableTxn,
  rules: Rule[],
  knownCategoryIds: Set<CategoryId>,
): CategoryId {
  const text = haystack(t);

  // 1. The user's own rules, longest match first so specific rules beat general ones.
  const sorted = [...rules].sort((a, b) => b.match.length - a.match.length);
  for (const r of sorted) {
    if (r.match && text.includes(r.match) && knownCategoryIds.has(r.category_id)) return r.category_id;
  }

  // Money in is never spending; it is shown for information only.
  if (t.amount > 0) return 'income';

  // 2. Built-in merchant keywords.
  for (const [cat, words] of Object.entries(MERCHANT_KEYWORDS)) {
    if (words.some((w) => text.includes(w))) return cat;
  }

  // 3. Endute's enrichment category, then the merchant category code.
  const e = t.enrichment_category?.toLowerCase().trim();
  if (e && ENRICHMENT_MAP[e]) return ENRICHMENT_MAP[e];
  const m = fromMCC(t.merchant_category_code);
  if (m) return m;

  return 'other';
}
