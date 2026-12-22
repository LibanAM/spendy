import { categorise, fromEnrichment, haystack, ruleKeyFor, type CategorisableTxn } from '@shared/categorise';

const known = new Set(['groceries', 'eating_out', 'custom', 'other']);
const tx = (over: Partial<CategorisableTxn> = {}): CategorisableTxn => ({ description: 'Card payment', amount: -5, ...over });

describe('fromEnrichment', () => {
  it('maps full paths, children and parents', () => {
    expect(fromEnrichment('Food & Dining > Groceries')).toBe('groceries');
    expect(fromEnrichment('Food & Dining > Pizza')).toBe('eating_out'); // falls back to the parent
    expect(fromEnrichment('  Transport ')).toBe('transport');
    expect(fromEnrichment('Unknown > Supermarkets')).toBe('groceries'); // child
  });
  it('returns null for blank or unknown categories', () => {
    expect(fromEnrichment(null)).toBeNull();
    expect(fromEnrichment(undefined)).toBeNull();
    expect(fromEnrichment('')).toBeNull();
    expect(fromEnrichment('Mystery > Nothing')).toBeNull();
  });
});

describe('haystack and ruleKeyFor', () => {
  it('joins the merchant, counterparty and description in lower case', () => {
    expect(haystack(tx({ merchant_name: 'Tesco', counterparty: 'TESCO PLC', description: 'Store 1' }))).toBe('tesco tesco plc store 1');
    expect(haystack(tx({ merchant_name: null, counterparty: undefined }))).toBe('card payment');
  });
  it('builds a rule key without trailing reference numbers', () => {
    expect(ruleKeyFor(tx({ merchant_name: 'Tesco Stores 3456' }))).toBe('tesco stores');
    expect(ruleKeyFor(tx({ merchant_name: '', counterparty: 'Mr  Smith' }))).toBe('mr smith');
    expect(ruleKeyFor(tx({ description: 'A'.repeat(60) }))).toHaveLength(40);
    expect(ruleKeyFor({ description: '', amount: 1 })).toBe('');
  });
});

describe('savings and investments', () => {
  it('maps Endute savings and investment categories', () => {
    expect(fromEnrichment('Savings & Investments')).toBe('investments');
    expect(fromEnrichment('Finance > Investments')).toBe('investments');
    expect(fromEnrichment('Savings')).toBe('savings');
    expect(fromEnrichment('Pensions')).toBe('investments');
  });
  it('recognises common UK platforms and keeps them out of Other', () => {
    const k = new Set(['other', 'savings', 'investments']);
    expect(categorise(tx({ merchant_name: 'VANGUARD ISA' }), [], k)).toBe('investments');
    expect(categorise(tx({ description: 'Trading 212 deposit' }), [], k)).toBe('investments');
    expect(categorise(tx({ description: 'Monzo savings pot' }), [], k)).toBe('savings');
    expect(categorise(tx({ description: 'Potato shop' }), [], k)).toBe('other');
  });
});

describe('categorise', () => {
  it('prefers the user rules, longest first, only for categories that still exist', () => {
    const rules = [
      { match: 'tesco', category_id: 'custom' },
      { match: 'tesco express', category_id: 'eating_out' },
      { match: 'tesco', category_id: 'deleted' },
      { match: '', category_id: 'custom' },
    ];
    expect(categorise(tx({ merchant_name: 'Tesco Express' }), rules, known)).toBe('eating_out');
    expect(categorise(tx({ merchant_name: 'Tesco' }), rules, known)).toBe('custom');
    expect(categorise(tx({ merchant_name: 'Tesco' }), [{ match: 'tesco', category_id: 'deleted' }], known)).toBe('groceries');
  });
  it('treats money in as income', () => {
    expect(categorise(tx({ amount: 50, merchant_name: 'Tesco' }), [], known)).toBe('income');
  });
  it('uses Endute enrichment, then keywords, then the card code, then other', () => {
    expect(categorise(tx({ enrichment_category: 'Entertainment' }), [], known)).toBe('entertainment');
    expect(categorise(tx({ merchant_name: 'Spotify' }), [], known)).toBe('subscriptions');
    expect(categorise(tx({ description: 'zzz', merchant_category_code: '5411' }), [], known)).toBe('groceries');
    expect(categorise(tx({ description: 'zzz' }), [], known)).toBe('other');
    expect(categorise(tx({ description: 'zzz', merchant_category_code: '1' }), [], known)).toBe('other');
  });
  it('only matches keywords at the start of a word (Netflix is not TfL)', () => {
    expect(categorise(tx({ merchant_name: 'NETFLIX.COM' }), [], known)).toBe('subscriptions');
    expect(categorise(tx({ merchant_name: 'TFL TRAVEL CH' }), [], known)).toBe('transport');
    expect(categorise(tx({ description: 'xtfl then tfl' }), [], known)).toBe('transport');
    expect(categorise(tx({ description: 'xtfl only' }), [], known)).toBe('other');
  });
  it.each([
    ['5422', 'groceries'], ['5499', 'groceries'], ['5812', 'eating_out'], ['4111', 'transport'], ['4121', 'transport'],
    ['5541', 'transport'], ['5542', 'transport'], ['7523', 'transport'], ['4900', 'bills'], ['4814', 'bills'],
    ['6300', 'bills'], ['5912', 'health'], ['8011', 'health'], ['7832', 'entertainment'], ['7922', 'entertainment'],
    ['7991', 'entertainment'], ['7996', 'entertainment'], ['5651', 'shopping'], ['9999', 'other'], ['abc', 'other'],
  ])('maps card code %s to %s', (mcc, cat) => {
    expect(categorise(tx({ description: 'zzz', merchant_category_code: mcc }), [], known)).toBe(cat);
  });
});
