import { describe, test, expect } from 'bun:test';
import { ALUMEN_MATERIALS, ALUMEN_EDGINGS, companyStorageKey, exactCatalogName, alumenEdgingForMaterial } from './companyCatalog';
import { buildCuttingListCSV } from './cuttingListCsv';

describe('separate company catalogs', () => {
  test('preserves ABV saved data keys without sharing them with Alumen', () => {
    for (const key of ['cuttingLists', 'fastcut_draft', 'fast_cut_optimization_history']) {
      expect(companyStorageKey(key, 'abv')).toBe(key);
      expect(companyStorageKey(key, 'alumen')).toBe(`${key}:alumen`);
      expect(companyStorageKey(key, 'alumen')).not.toBe(companyStorageKey(key, 'abv'));
    }
  });
  test('contains all 178 Alumen sheets and 99 edging names, not ABV replacements', () => {
    expect(ALUMEN_MATERIALS.length).toBe(178);
    expect(ALUMEN_EDGINGS.length).toBe(99);
    expect(ALUMEN_MATERIALS).toContain('Storm Grey Melamine  ');
    expect(ALUMEN_MATERIALS).toContain('Mel Havard Cherry');
    expect(ALUMEN_MATERIALS).toContain('Hlaf Black');
    expect(ALUMEN_MATERIALS).not.toContain('High Gloss melamine');
    expect(ALUMEN_EDGINGS).toContain('Edging HG Iceberge White 1mm');
    expect(ALUMEN_EDGINGS).not.toContain('Colour Edging');
  });
  test('returns exact source spelling and whitespace, never a different catalog name', () => {
    expect(exactCatalogName('storm grey melamine', ALUMEN_MATERIALS)).toBe('Storm Grey Melamine  ');
    expect(exactCatalogName('Mel Harvard Cherry', ALUMEN_MATERIALS)).toBeNull();
    expect(exactCatalogName('Storm grey matt', ALUMEN_MATERIALS)).toBeNull();
  });
  test('Alumen defaults use its edging catalog', () => {
    expect(alumenEdgingForMaterial('White Melamine')).toBe('White 1mm matte');
    expect(alumenEdgingForMaterial('HG Storm Grey')).toBe('HG Storm Grey 1mm');
    expect(ALUMEN_EDGINGS).toContain(alumenEdgingForMaterial('White Melamine', true));
  });
});

describe('MaxCut cutting-list export', () => {
  const item = { length: 600, width: 400, quantity: 2, material: 'Storm Grey Melamine  ', edging: '2 Long 1 Short', edgingMaterial: 'Storm Grey 1mm Edging' };
  test('retains the existing 38-column outline with exact Alumen names', () => {
    const [sep, header, row] = buildCuttingListCSV([item], 'alumen').split('\n');
    const fields = row.split(',').map(value => value.slice(1, -1));
    expect(sep).toBe('Sep=,');
    expect(header.split(',').length).toBe(38);
    expect(fields.length).toBe(38);
    expect(header.split(',').slice(0, 5)).toEqual(['"Type"', '"Name"', '"Length"', '"Width"', '"Quantity"']);
    expect(fields.slice(2, 5)).toEqual(['600 mm', '400 mm', '2']);
    expect(fields[7]).toBe('Storm Grey Melamine  ');
    expect(fields.slice(8, 12)).toEqual(['Storm Grey 1mm Edging', 'Storm Grey 1mm Edging', 'Storm Grey 1mm Edging', '']);
    expect(fields.slice(-3)).toEqual(['', '0', '0']);
  });
  test('rejects ABV names for Alumen without changing ABV exports', () => {
    const abvItem = { ...item, material: 'Storm grey matt', edgingMaterial: 'Colour Edging' };
    expect(() => buildCuttingListCSV([abvItem], 'alumen')).toThrow('Choose an Alumen');
    expect(buildCuttingListCSV([abvItem], 'abv')).toContain('"Storm grey matt"');
  });
  test('escapes quotes without losing customer notes', () => {
    expect(buildCuttingListCSV([{ ...item, notes: 'Kitchen, "doors"' }], 'alumen')).toContain('"Kitchen, ""doors"""');
  });
});