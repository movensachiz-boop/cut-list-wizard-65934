import { ALUMEN_MATERIALS, ALUMEN_EDGINGS, exactCatalogName, CompanyId } from './companyCatalog';

export interface CsvCuttingItem {
  length: number; width: number; quantity: number;
  material: string; edging: string; edgingMaterial: string; notes?: string;
}

export const MAXCUT_HEADER = '"Type","Name","Length","Width","Quantity","Notes","Can Rotate (0 = No / 1 = Yes / 2 = Same As Material)","Material","Edging Length 1","Edging Length 2","Edging Width 1","Edging Width 2","Include Edging Thickness","Note 1","Note 2","Note 3","Note 4","Group","Report Tags","Import ID","Parent ID","Library Item Name","Holes Length 1","Holes Length 2","Holes Width 1","Holes Width 2","Grooving Length 1","Grooving Length 2","Grooving Width 1","Grooving Width 2","Material Tag","Edging Length 1 Tag","Edging Length 2 Tag","Edging Width 1 Tag","Edging Width 2 Tag","Apply Machining Charge","Long Expansion","Short Expansion"';
const quote = (value: string | number) => '"' + String(value).replace(/"/g, '""') + '"';

export function buildCuttingListCSV(items: CsvCuttingItem[], company: CompanyId = 'abv'): string {
  const rows = ['Sep=,', MAXCUT_HEADER];
  for (const [index, item] of items.entries()) {
    const material = company === 'alumen' ? exactCatalogName(item.material, ALUMEN_MATERIALS) : item.material;
    const edging = company === 'alumen' && item.edging !== 'None' ? exactCatalogName(item.edgingMaterial, ALUMEN_EDGINGS) : item.edgingMaterial;
    if (!material || (item.edging !== 'None' && !edging)) {
      throw new Error(`Choose an Alumen catalog material and edging for item ${index + 1} before exporting.`);
    }
    const positions: Record<string, number[]> = {
      'None': [], '1 Long': [0], '2 Long': [0, 1], '1 Short': [2], '2 Short': [2, 3],
      'All Round': [0, 1, 2, 3], '4 Sides': [0, 1, 2, 3],
      '1 Long 1 Short': [0, 2], '2 Long 1 Short': [0, 1, 2], '1 Long 2 Short': [0, 2, 3],
      '3 Sides (1L, 2S)': [0, 2, 3], '3 Sides (2L, 1S)': [0, 1, 2],
    };
    const edges = Array.from({ length: 4 }, (_, position) => (positions[item.edging] || []).includes(position) ? edging || '' : '');
    const values: (string | number)[] = Array(38).fill('');
    values.splice(0, 13, 'Input Panel', '', `${item.length} mm`, `${item.width} mm`, item.quantity,
      item.notes || '', 'IfNoGrain', material, ...edges, 'False');
    values[19] = index + 1;
    values[20] = index + 1;
    values[36] = 0;
    values[37] = 0;
    rows.push(values.map(quote).join(','));
  }
  return rows.join('\n');
}
