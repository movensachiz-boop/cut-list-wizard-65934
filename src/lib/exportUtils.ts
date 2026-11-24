import { Sheet, PlacedPart, calculateTotalStats, CutSequence } from './sheetOptimizer';
import { detectEdgesNeedingBanding } from './edgingDetector';
import { buildCuttingListCSV } from './cuttingListCsv';
import { getActiveCompany } from './companyCatalog';

// Interface for cutting list items (before optimization)
interface CuttingItem {
  id: string;
  length: number;
  width: number;
  quantity: number;
  material: string;
  edging: string;
  edgingMaterial: string;
  notes?: string;
}

// Export cutting list items to CSV (Meza-compatible format)
export function exportCuttingListToCSV(items: CuttingItem[], jobName: string = 'cutting_list'): void {
  downloadFile(buildCuttingListCSV(items, getActiveCompany()), `${jobName}.csv`, 'text/csv');
}

// Legacy CSV export for optimized sheets (kept for backwards compatibility)
export function exportToCSV(sheets: Sheet[], jobName: string = 'cutting_list'): void {
  const csvRows: string[] = [];
  
  // Header
  csvRows.push('Sheet,Part ID,Width (mm),Height (mm),X Position,Y Position,Rotated,Material,Edging Type,Edging Material,Edging Left,Edging Right,Edging Top,Edging Bottom,Waste %');
  
  // Data rows
  sheets.forEach((sheet, sheetIndex) => {
    sheet.parts.forEach((part) => {
      const edges = detectEdgesNeedingBanding(part.edging, part.rotated);
      csvRows.push([
        `Sheet ${sheetIndex + 1}`,
        part.id,
        part.width,
        part.height,
        part.x,
        part.y,
        part.rotated ? 'Yes' : 'No',
        part.material || '',
        part.edging || '',
        part.edgingMaterial || '',
        edges.left ? 'Yes' : '',
        edges.right ? 'Yes' : '',
        edges.top ? 'Yes' : '',
        edges.bottom ? 'Yes' : '',
        sheet.wastePercentage.toFixed(2),
      ].join(','));
    });
  });
  
  // Add summary
  const stats = calculateTotalStats(sheets);
  csvRows.push('');
  csvRows.push('Summary');
  csvRows.push(`Total Sheets,${stats.totalSheets}`);
  csvRows.push(`Total Area (m²),${(stats.totalArea / 1000000).toFixed(2)}`);
  csvRows.push(`Used Area (m²),${(stats.totalUsedArea / 1000000).toFixed(2)}`);
  csvRows.push(`Waste Area (m²),${(stats.totalWaste / 1000000).toFixed(2)}`);
  csvRows.push(`Average Waste %,${stats.averageWastePercentage.toFixed(2)}`);
  
  downloadFile(csvRows.join('\n'), `${jobName}.csv`, 'text/csv');
}

export function exportToExcel(sheets: Sheet[], jobName: string = 'cutting_list'): void {
  // Create Excel-compatible CSV with tabs
  const rows: string[] = [];
  
  rows.push('FAST CUT - CUTTING LIST');
  rows.push(`Job: ${jobName}\tDate: ${new Date().toLocaleDateString()}`);
  rows.push('');
  
  sheets.forEach((sheet, sheetIndex) => {
    rows.push(`SHEET ${sheetIndex + 1}\t${sheet.type.toUpperCase()}\t${sheet.width} × ${sheet.height} mm`);
    rows.push('Part ID\tWidth\tHeight\tX\tY\tRotated\tMaterial\tEdging Type\tEdging Material\tEdging Left\tEdging Right\tEdging Top\tEdging Bottom\tWaste %');
    
    sheet.parts.forEach((part) => {
      const edges = detectEdgesNeedingBanding(part.edging, part.rotated);
      rows.push([
        part.id,
        part.width,
        part.height,
        part.x,
        part.y,
        part.rotated ? 'Yes' : 'No',
        part.material || '-',
        part.edging || '-',
        part.edgingMaterial || '-',
        edges.left ? 'Yes' : '-',
        edges.right ? 'Yes' : '-',
        edges.top ? 'Yes' : '-',
        edges.bottom ? 'Yes' : '-',
        sheet.wastePercentage.toFixed(2),
      ].join('\t'));
    });
    
    if (sheet.cutSequence) {
      rows.push('');
      rows.push('CUT SEQUENCE');
      rows.push('Step\tType\tPosition\tDescription');
      sheet.cutSequence.forEach(cut => {
        rows.push(`${cut.step}\t${cut.type}\t${cut.position}mm\t${cut.description}`);
      });
    }
    
    rows.push('');
  });
  
  // Summary
  const stats = calculateTotalStats(sheets);
  rows.push('SUMMARY');
  rows.push(`Total Sheets\t${stats.totalSheets}`);
  rows.push(`Total Area\t${(stats.totalArea / 1000000).toFixed(2)} m²`);
  rows.push(`Used Area\t${(stats.totalUsedArea / 1000000).toFixed(2)} m²`);
  rows.push(`Waste Area\t${(stats.totalWaste / 1000000).toFixed(2)} m²`);
  rows.push(`Average Waste\t${stats.averageWastePercentage.toFixed(2)}%`);
  
  downloadFile(rows.join('\n'), `${jobName}.xls`, 'application/vnd.ms-excel');
}

// PDF export - Only shows optimization layouts (sheet visualizations)
export function exportSheetLayoutToPDF(sheets: Sheet[], jobName: string = 'layouts'): void {
  const html = generatePrintableHTML(sheets, jobName);
  
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  }
}

function generatePrintableHTML(sheets: Sheet[], jobName: string): string {
  const stats = calculateTotalStats(sheets);
  // A4 landscape is ~277mm x 190mm printable. For 2 sheets side by side with gaps, each sheet max ~130mm wide
  // Standard sheet is 2750x1830mm, so scale = 130/2750 ≈ 0.047
  const scale = 0.13; // Smaller scale to fit 2 full sheets on A4 landscape
  
  // Group sheets into pairs (2 per page)
  let pagesHTML = '';
  
  for (let i = 0; i < sheets.length; i += 2) {
    const sheetsOnPage = sheets.slice(i, i + 2);
    
    pagesHTML += `<div class="page">`;
    pagesHTML += `<div class="sheets-row">`;
    
    sheetsOnPage.forEach((sheet, idx) => {
      const sheetIndex = i + idx;
      pagesHTML += `
        <div class="sheet-item">
          <div class="sheet-header">Sheet ${sheetIndex + 1} - ${sheet.type.toUpperCase()} (${sheet.wastePercentage.toFixed(1)}% waste)</div>
          <svg width="${sheet.width * scale}" height="${sheet.height * scale}" class="sheet-svg">
            <rect x="0" y="0" width="${sheet.width * scale}" height="${sheet.height * scale}" fill="#f5f5f5" stroke="#333" stroke-width="1"/>
            ${sheet.parts.map((part, partIndex) => {
              const hue = (partIndex * 137.5) % 360;
              const edges = detectEdgesNeedingBanding(part.edging, part.rotated);
              
              let edgingLines = '';
              if (edges.top) edgingLines += `<line x1="${part.x * scale}" y1="${part.y * scale}" x2="${(part.x + part.width) * scale}" y2="${part.y * scale}" stroke="#22c55e" stroke-width="2"/>`;
              if (edges.bottom) edgingLines += `<line x1="${part.x * scale}" y1="${(part.y + part.height) * scale}" x2="${(part.x + part.width) * scale}" y2="${(part.y + part.height) * scale}" stroke="#22c55e" stroke-width="2"/>`;
              if (edges.left) edgingLines += `<line x1="${part.x * scale}" y1="${part.y * scale}" x2="${part.x * scale}" y2="${(part.y + part.height) * scale}" stroke="#22c55e" stroke-width="2"/>`;
              if (edges.right) edgingLines += `<line x1="${(part.x + part.width) * scale}" y1="${part.y * scale}" x2="${(part.x + part.width) * scale}" y2="${(part.y + part.height) * scale}" stroke="#22c55e" stroke-width="2"/>`;
              
              const fontSize = Math.min(part.width * scale * 0.15, part.height * scale * 0.2, 8);
              
              return `
                <rect x="${part.x * scale}" y="${part.y * scale}" width="${part.width * scale}" height="${part.height * scale}" fill="hsl(${hue}, 70%, 85%)" stroke="hsl(${hue}, 70%, 40%)" stroke-width="1"/>
                ${edgingLines}
                <text x="${(part.x + part.width / 2) * scale}" y="${(part.y + part.height / 2) * scale}" text-anchor="middle" dominant-baseline="middle" font-size="${fontSize}" font-weight="bold" fill="#333">${part.width}×${part.height}</text>
              `;
            }).join('')}
          </svg>
        </div>
      `;
    });
    
    pagesHTML += `</div></div>`;
  }
  
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Fast Cut - ${jobName}</title>
      <style>
        @page { size: A4 landscape; margin: 5mm; }
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; margin: 0; padding: 5px; font-size: 9px; }
        .page { page-break-after: always; padding: 5px; }
        .page:last-child { page-break-after: auto; }
        .header { text-align: center; margin-bottom: 8px; }
        .header h1 { font-size: 12px; margin: 0 0 3px 0; }
        .header .info { font-size: 8px; color: #666; }
        .sheets-row { display: flex; justify-content: center; align-items: flex-start; gap: 20px; }
        .sheet-item { border: 1px solid #999; padding: 4px; background: #fff; }
        .sheet-header { font-size: 9px; font-weight: bold; margin-bottom: 3px; text-align: center; }
        .sheet-svg { display: block; max-width: 100%; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Fast Cut - Optimization Layout</h1>
        <div class="info">Job: ${jobName} | Date: ${new Date().toLocaleDateString()} | Sheets: ${stats.totalSheets} | Used: ${(stats.totalUsedArea / 1000000).toFixed(2)} m² | Waste: ${stats.averageWastePercentage.toFixed(1)}%</div>
      </div>
      ${pagesHTML}
    </body>
    </html>
  `;
}

function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}