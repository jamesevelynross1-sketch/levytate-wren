import type { HrSheet } from "./hr-spreadsheet";

// Bound expansion before giving a workbook to the sheet reader.
export function checkWorkbookSize(buffer: ArrayBuffer) {
  const v = new DataView(buffer);
  if (v.byteLength < 22 || v.byteLength > 2_000_000)
    throw Error("Choose an XLSX workbook under 2 MB.");
  let end = v.byteLength - 22;
  while (
    end >= Math.max(0, v.byteLength - 65557) &&
    v.getUint32(end, true) !== 0x06054b50
  )
    end--;
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50)
    throw Error("Choose a valid unencrypted XLSX workbook.");
  const count = v.getUint16(end + 10, true);
  let pos = v.getUint32(end + 16, true),
    total = 0;
  if (count > 256)
    throw Error("Export the employee sheet to a smaller workbook.");
  for (let i = 0; i < count; i++) {
    if (
      pos + 46 > end ||
      v.getUint32(pos, true) !== 0x02014b50 ||
      v.getUint16(pos + 8, true) & 1
    )
      throw Error("Choose a valid unencrypted XLSX workbook.");
    total += v.getUint32(pos + 24, true);
    if (total > 12_000_000)
      throw Error(
        "The expanded workbook exceeds 12 MB. Export just the employee list.",
      );
    pos +=
      46 +
      v.getUint16(pos + 28, true) +
      v.getUint16(pos + 30, true) +
      v.getUint16(pos + 32, true);
  }
}
export async function readHrWorkbook(file: File): Promise<HrSheet[]> {
  const bytes = await file.arrayBuffer();
  checkWorkbookSize(bytes);
  const worker = new Worker(new URL("./hr-xlsx.worker.ts", import.meta.url));
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    const timer = setTimeout(() => {
      stop();
      reject(
        Error(
          "This workbook is too complex. Export the employee sheet as CSV.",
        ),
      );
    }, 15000);
    worker.onmessage = ({
      data,
    }: {
      data: { sheets?: HrSheet[]; error?: string };
    }) => {
      stop();
      if (data.sheets) resolve(data.sheets);
      else reject(Error(data.error || "Could not read this workbook."));
    };
    worker.onerror = () => {
      stop();
      reject(
        Error(
          "Could not read this workbook. Export the employee sheet as CSV.",
        ),
      );
    };
    worker.postMessage(bytes, [bytes]);
  });
}
