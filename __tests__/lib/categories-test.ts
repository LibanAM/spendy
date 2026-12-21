import {
  CATEGORY_COLOURS, DEFAULT_CATEGORIES, lastEmoji, nextFreeColour, slugify,
} from '@/lib/categories';

describe('colours', () => {
  it('has 30 different swatches and every built-in colour is one of them', () => {
    expect(new Set(CATEGORY_COLOURS).size).toBe(30);
    for (const c of DEFAULT_CATEGORIES) expect(CATEGORY_COLOURS).toContain(c.color);
  });
  it('picks the first swatch nobody is using, ignoring case', () => {
    expect(nextFreeColour([])).toBe(CATEGORY_COLOURS[0]);
    expect(nextFreeColour([CATEGORY_COLOURS[0].toLowerCase(), CATEGORY_COLOURS[1]])).toBe(CATEGORY_COLOURS[2]);
  });
  it('starts again when all are taken', () => {
    expect(nextFreeColour(CATEGORY_COLOURS)).toBe(CATEGORY_COLOURS[0]);
  });
});

describe('lastEmoji', () => {
  it('keeps only the last character typed', () => {
    expect(lastEmoji('')).toBe('');
    expect(lastEmoji('   ')).toBe('');
    expect(lastEmoji('🐶🎁')).toBe('🎁');
    expect(lastEmoji('👨‍👩‍👧')).toBe('👨‍👩‍👧');
  });
  describe('without Intl.Segmenter', () => {
    const real = (Intl as any).Segmenter;
    beforeAll(() => { (Intl as any).Segmenter = undefined; });
    afterAll(() => { (Intl as any).Segmenter = real; });
    it('falls back to code points', () => {
      expect(lastEmoji('ab')).toBe('ab');
      expect(lastEmoji('abcdefghij🎁')).toBe('🎁');
    });
  });
  it('returns an empty string when the segmenter finds nothing', () => {
    const real = (Intl as any).Segmenter;
    (Intl as any).Segmenter = class { segment() { return []; } };
    try { expect(lastEmoji('x')).toBe(''); } finally { (Intl as any).Segmenter = real; }
  });
});

describe('slugify', () => {
  it('makes ids from names', () => {
    expect(slugify('  Dog Food! ')).toBe('dog_food');
    expect(slugify('!!!')).toBe('category');
    expect(slugify('x'.repeat(50))).toHaveLength(30);
  });
});
