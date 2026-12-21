import "server-only";
import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";
export async function excelReport(
  csv: string,
  filename: string,
  title: string,
) {
  const rows = parse(csv.replace(/^\uFEFF?sep=;\r?\n/, ""), {
    delimiter: ";",
    relax_column_count: true,
    bom: true,
  }) as string[][];
  return workbook(rows, title, filename.replace(/\.csv$/, ".xlsx"));
}
export async function workbook(
  rows: (string | number)[][],
  title: string,
  filename: string,
) {
  const book = new ExcelJS.Workbook();
  book.creator = "Szczypta Ciepła";
  const sheet = book.addWorksheet(title, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  for (const [index, values] of rows.entries()) {
    const row = sheet.addRow(
      values.map((value) =>
        typeof value === "string" && /^-?\d+,\d{2}$/.test(value)
          ? Number(value.replace(",", "."))
          : value,
      ),
    );
    const heading = index === 0 || values.length === 1;
    row.height = heading ? 28 : 21;
    row.eachCell((cell) => {
      cell.font = {
        name: "Calibri",
        size: 11,
        bold: heading,
        color: { argb: heading ? "FFFFFFFF" : "FF182432" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb: heading ? "FF223144" : index % 2 ? "FFF1F5F9" : "FFFFFFFF",
        },
      };
      if (typeof cell.value === "number") cell.numFmt = "#,##0.00";
      const column = sheet.getColumn(cell.col);
      column.width = Math.min(
        65,
        Math.max(column.width || 15, cell.text.length + 4),
      );
    });
  }
  if (rows.length > 1 && rows.every((r) => r.length === rows[0].length))
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: rows.length, column: rows[0].length },
    };
  return new Response(new Uint8Array(await book.xlsx.writeBuffer()), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="' + filename + '"',
      "Cache-Control": "no-store",
    },
  });
}
export async function productRows(file: File) {
  if (file.size > 5 * 1024 * 1024)
    throw Error("Maksymalny rozmiar arkusza to 5 MB.");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount > 5001 || sheet.columnCount > 50)
    throw Error("Arkusz musi mieć maksymalnie 5000 produktów i 50 kolumn.");
  const keys = Array.from({ length: sheet.columnCount }, (_, i) =>
    sheet
      .getCell(1, i + 1)
      .text.trim()
      .toLowerCase(),
  );
  return (
    sheet
      .getRows(2, sheet.rowCount - 1)
      ?.map((r) =>
        Object.fromEntries(
          keys.map((k, i) => [k, r.getCell(i + 1).text.trim()]),
        ),
      ) ?? []
  );
}
