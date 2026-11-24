import alumen from './alumenCatalog.json';

export type CompanyId = 'abv' | 'alumen';
export const COMPANIES: { id: CompanyId; name: string }[] = [
  { id: 'abv', name: 'ABV ZIMBABWE' },
  { id: 'alumen', name: 'ALUMEN SHOP FITTERS' },
];
export const ALUMEN_MATERIALS = alumen.sheets.map(row => row.Name);
export const ALUMEN_EDGINGS = alumen.edgings.map(row => row.Name);
export const companyStorageKey = (key: string, company: CompanyId) =>
  company === 'abv' ? key : `${key}:${company}`;
export function getActiveCompany(): CompanyId {
  try { return localStorage.getItem('fastcut_active_company') === 'alumen' ? 'alumen' : 'abv'; }
  catch { return 'abv'; }
}

// Preserve the original Name field, including case, spelling and whitespace.
export function exactCatalogName(value: string, options: string[]): string | null {
  if (options.includes(value)) return value;
  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  const matches = options.filter(option => option.trim().toLowerCase().replace(/\s+/g, ' ') === normalized);
  return matches.length === 1 ? matches[0] : null;
}

export function alumenEdgingForMaterial(material: string, wide = false): string {
  const normalized = material.toLowerCase();
  const gloss = /\bhg\b|gloss/.test(normalized);
  const pairs: [RegExp, string, string][] = [
    [/white/, gloss ? 'HG White 1mm' : 'White 1mm matte', gloss ? 'HG White 32mm' : 'White 32mm Matte'],
    [/storm grey/, gloss ? 'HG Storm Grey 1mm' : 'Storm Grey 1mm Edging', gloss ? 'Edging HG Storm Grey 32mm' : 'Edging Storm Grey 32mm'],
    [/folkstone/, gloss ? 'Edging HG Folkstone Grey 1mm' : 'Folkstone Grey 1mm Matte', 'Edging Folkstone Grey 32mm'],
    [/brookhill/, 'Brookhill 1mm Edging', 'Brookhill 32mm Edging'],
    [/havard|harvard/, 'Edging Havard Cherry 1mm', 'Edging Havard Cherry 32mm'],
    [/coimbra/, 'Edging Coimbra 1mm', 'Edging Coimbra 32mm'],
    [/caraz/, gloss ? 'Edging HG Caraz 1mm' : 'Caraz Mel 1mm Edging', 'Caraz Mel 1mm Edging'],
    [/black/, gloss ? 'Edging HG Black 1mm' : 'Edging Black 1mm', 'Edging Black 32mm'],
  ];
  const pair = pairs.find(([pattern]) => pattern.test(normalized));
  return pair ? pair[wide ? 2 : 1] : (wide ? 'White 32mm Matte' : 'White 1mm matte');
}