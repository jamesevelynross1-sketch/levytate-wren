import readExcel from "read-excel-file/web-worker";

self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    const sheets = await readExcel(event.data, {
      worker: false,
      parseNumber: (value: string) => value,
    });
    const usable = sheets.filter(
      (s) =>
        s.data.length >= 2 &&
        s.data.length <= 501 &&
        s.data.every((row) => row.length <= 128),
    );
    if (!usable.length)
      throw Error(
        "Choose a worksheet with a header, up to 500 employees and up to 128 columns.",
      );
    self.postMessage({
      sheets: usable.map((s) => ({
        name: s.sheet,
        data: s.data.map((row) =>
          row.map((v) =>
            v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ""),
          ),
        ),
      })),
    });
  } catch {
    self.postMessage({
      error:
        "Choose an unencrypted workbook with a header row, up to 500 employees and up to 128 columns per sheet.",
    });
  }
};
