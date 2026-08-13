export type WorkbookCell = string | number | boolean | Date | null | undefined;

type WorkbookExport = {
  filename: string;
  sheetName: string;
  headers: string[];
  rows: WorkbookCell[][];
};

/** Generate a genuine, styled Office Open XML workbook in the browser.
 * ExcelJS stores strings as Unicode, so French and Arabic text remain intact
 * without the delimiter and encoding problems associated with CSV files. */
export async function exportStyledWorkbook({ filename, sheetName, headers, rows }: WorkbookExport) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Amana Digital CRM";
  workbook.company = "Amana Digital";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1, showGridLines: true }],
    properties: { defaultRowHeight: 21 },
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  worksheet.addRow(headers);
  rows.forEach(row => worksheet.addRow(row.map(value => value ?? "")));
  worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

  const border = {
    top: { style: "thin" as const, color: { argb: "FFD7E1F0" } },
    left: { style: "thin" as const, color: { argb: "FFD7E1F0" } },
    bottom: { style: "thin" as const, color: { argb: "FFD7E1F0" } },
    right: { style: "thin" as const, color: { argb: "FFD7E1F0" } },
  };

  worksheet.getRow(1).eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B3B91" } };
    cell.font = { name: "Arial", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = border;
  });
  worksheet.getRow(1).height = 26;

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.eachCell({ includeEmpty: true }, cell => {
      cell.font = { name: "Arial", size: 10, color: { argb: "FF17233D" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: typeof cell.value === "number" ? "right" : "left",
      };
      cell.border = border;
      if (rowNumber % 2 === 0) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F6FD" } };
      }
    });
  });

  headers.forEach((header, index) => {
    const values = [header, ...rows.map(row => String(row[index] ?? ""))];
    const column = worksheet.getColumn(index + 1);
    column.width = Math.min(44, Math.max(12, ...values.map(value => value.length + 2)));
    if (header.includes("(MAD)")) column.numFmt = '#,##0.00 "MAD"';
    if (header.includes("(%)")) column.numFmt = '0"%"';
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([new Uint8Array(buffer)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
