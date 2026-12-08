"use client";

import { useState } from "react";
import { FileUp } from "lucide-react";
import { MvpModal } from "./MvpUi";
import { useMvpWorkspace } from "./MvpWorkspaceStore";
import { authenticatedClientFetch } from "@/lib/levytate/client-session";
import {
  hrFields,
  mapHrRows,
  readTextSheet,
  suggestMapping,
  type HrField,
  type HrSheet,
  type HrSource,
  type Mapping,
} from "@/lib/levytate/mvp/hr-spreadsheet";
import type { HrPreview } from "@/lib/levytate/mvp/hr-plan";

const selectStyle = "lt-control min-h-11 w-full px-3 text-sm";
export function HrPeopleImporter() {
  const { data, meta, sessionReconnect, sessionRecovery } = useMvpWorkspace();
  const [open, setOpen] = useState(false),
    [source, setSource] = useState<HrSource>("generic");
  const [sheets, setSheets] = useState<HrSheet[]>([]),
    [index, setIndex] = useState(0),
    [mapping, setMapping] = useState<Mapping>({});
  const [paste, setPaste] = useState(""),
    [showPaste, setShowPaste] = useState(false),
    [busy, setBusy] = useState(false);
  const [review, setReview] = useState<HrPreview | null>(null),
    [error, setError] = useState(""),
    [receipt, setReceipt] = useState("");
  const [importId, setImportId] = useState(""),
    [overrides, setOverrides] = useState<Record<number, string>>({});
  const sheet = sheets[index],
    headers = sheet?.data[0] ?? [];
  const managers = data.employees.filter(
    (e) => e.status === "Active" && e.platformRole === "Line Manager",
  );
  const changeCount =
    review?.rows.filter((r) => r.state === "New" || r.state === "Changed")
      .length ?? 0;
  function resetPreview() {
    setReview(null);
    setOverrides({});
    setError("");
    setImportId(crypto.randomUUID());
  }
  function close() {
    if (busy) return;
    setOpen(false);
    setSheets([]);
    setPaste("");
    setShowPaste(false);
    resetPreview();
  }
  function selectSheet(available: HrSheet[], i: number, preset: HrSource) {
    const s = available[i];
    if (
      !s ||
      s.data.length < 2 ||
      s.data.length > 501 ||
      s.data[0].length > 128
    )
      throw Error(
        "Include one heading row and between 1 and 500 employee rows.",
      );
    resetPreview();
    setSheets(available);
    setIndex(i);
    setMapping(suggestMapping(s.data[0], preset));
    setPaste("");
    setShowPaste(false);
  }
  function fail(e: unknown) {
    setError(e instanceof Error ? e.message : "Check the file and try again.");
  }
  async function readFile(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (file.size > 2_000_000) throw Error("Choose a file under 2 MB.");
      const ext = file.name.split(".").pop()?.toLowerCase();
      if (!ext || !["csv", "tsv", "xlsx"].includes(ext))
        throw Error("Choose a CSV, TSV or XLSX file.");
      const available =
        ext === "xlsx"
          ? await (
              await import("@/lib/levytate/mvp/hr-xlsx")
            ).readHrWorkbook(file)
          : [readTextSheet(await file.text())];
      selectSheet(available, 0, source);
    } catch (e) {
      setSheets([]);
      resetPreview();
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  async function submit(action: "preview" | "apply") {
    if (!meta || !sheet || busy) return;
    setBusy(true);
    setError("");
    try {
      const rows = mapHrRows(sheet.data, mapping).map((r) =>
        overrides[r.line]
          ? {
              ...r,
              managerEmail: overrides[r.line],
              managerExternal: "",
              managerName: "",
            }
          : r,
      );
      const response = await authenticatedClientFetch(
        "/api/levytate-workspace/hr-import",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            source,
            rows,
            importId,
            token: action === "apply" ? review?.token : undefined,
          }),
        },
        { email: meta.userEmail, organisationId: meta.organisationId },
      );
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) setReview(null);
        throw Error(result.message || "Could not confirm the import.");
      }
      if (action === "preview") {
        setReview(result);
        return;
      }
      setReceipt(
        result.count +
          " People record" +
          (result.count === 1 ? "" : "s") +
          " saved.",
      );
      setOpen(false);
      setSheets([]);
      setPaste("");
      setShowPaste(false);
      setOverrides({});
      setReview(null);
      await sessionReconnect?.reconnect();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mb-4">
      <button
        type="button"
        className="lt-button lt-primary"
        disabled={!!sessionRecovery}
        onClick={() => {
          resetPreview();
          setOpen(true);
          setReceipt("");
        }}
      >
        <FileUp size={17} aria-hidden="true" /> Import from your HR system
      </button>
      {receipt && (
        <p role="status" className="mt-2 text-sm font-semibold text-lt-accent">
          {receipt}
        </p>
      )}
      {open && (
        <MvpModal
          wide
          title="Import from your HR system"
          eyebrow="People directory"
          onClose={close}
        >
          <fieldset disabled={busy} className="space-y-5">
            <p className="text-sm leading-6 text-lt-secondary">
              Use an employee export with one person per row. You can check
              every change before saving. Account invitations are managed
              separately.
            </p>
            <div className="grid items-end gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                HR system
                <select
                  className={selectStyle}
                  value={source}
                  onChange={(e) => {
                    const next = e.target.value as HrSource;
                    setSource(next);
                    resetPreview();
                    setMapping(suggestMapping(headers, next));
                  }}
                >
                  <option value="generic">
                    Other HR system or spreadsheet
                  </option>
                  <option value="hibob">HiBob (Bob)</option>
                </select>
              </label>
              <label className="text-sm font-semibold">
                Employee export
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx"
                  className="mt-1 block w-full text-sm"
                  onChange={(e) => {
                    void readFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <p className="text-xs text-lt-muted">
              CSV, TSV or Excel (.xlsx) · Up to 500 people and 2 MB.{" "}
              <button
                type="button"
                className="font-semibold text-lt-accent underline"
                onClick={() => setShowPaste(!showPaste)}
              >
                Paste spreadsheet rows
              </button>
            </p>
            {showPaste && (
              <div className="space-y-2">
                <label className="block text-sm font-semibold">
                  Rows including headings
                  <textarea
                    className={selectStyle + " min-h-24"}
                    value={paste}
                    onChange={(e) => setPaste(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="lt-button lt-secondary"
                  onClick={() => {
                    try {
                      selectSheet([readTextSheet(paste)], 0, source);
                    } catch (e) {
                      fail(e);
                    }
                  }}
                >
                  Use pasted rows
                </button>
              </div>
            )}
            {sheets.length > 1 && (
              <label className="block text-sm font-semibold">
                Worksheet
                <select
                  className={selectStyle}
                  value={index}
                  onChange={(e) =>
                    selectSheet(sheets, Number(e.target.value), source)
                  }
                >
                  {sheets.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {sheet && !review && (
              <div className="space-y-3">
                <h3 className="text-base font-semibold">Match columns</h3>
                <p className="text-sm text-lt-muted">
                  Match name, work email, job title and department. Include the
                  HR employee ID for repeat imports. Blank optional values keep
                  existing details.
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(Object.keys(hrFields) as HrField[]).map((field) => (
                    <label key={field} className="text-xs font-semibold">
                      {hrFields[field]}
                      <select
                        className={selectStyle}
                        value={mapping[field] ?? ""}
                        onChange={(e) => {
                          resetPreview();
                          const next = { ...mapping };
                          if (e.target.value === "") delete next[field];
                          else next[field] = Number(e.target.value);
                          setMapping(next);
                        }}
                      >
                        <option value="">Skip column</option>
                        {headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h || "Untitled"} · {i + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {review && (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold">Review changes</h3>
                  <button
                    type="button"
                    className="text-sm font-semibold text-lt-accent"
                    onClick={() => setReview(null)}
                  >
                    Edit column mapping
                  </button>
                </div>
                <p role="status" className="text-sm font-semibold">
                  {(["New", "Changed", "Unchanged", "Issue"] as const)
                    .map(
                      (s) =>
                        review.rows.filter((r) => r.state === s).length +
                        " " +
                        (s === "Issue" ? "issues" : s.toLowerCase()),
                    )
                    .join(" · ")}
                </p>
                <div className="max-h-72 overflow-auto rounded-xl border border-lt-border">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-white">
                      <tr>
                        {["Row", "Employee", "Change", "Details"].map((h) => (
                          <th key={h} className="p-2">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {review.rows.map((r) => (
                        <tr key={r.line}>
                          <td className="p-2">{r.line || "—"}</td>
                          <td className="p-2">{r.name}</td>
                          <td className="p-2">{r.state}</td>
                          <td className="p-2">
                            {r.detail}
                            {r.managerProblem && managers.length > 0 && (
                              <select
                                aria-label={"Manager for row " + r.line}
                                className={selectStyle}
                                value={overrides[r.line] ?? ""}
                                onChange={(e) =>
                                  setOverrides({
                                    ...overrides,
                                    [r.line]: e.target.value,
                                  })
                                }
                              >
                                <option value="">
                                  Choose a workspace manager
                                </option>
                                {managers.map((m) => (
                                  <option key={m.id} value={m.email}>
                                    {m.name} · {m.email}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm font-semibold text-lt-risk">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {sheet &&
                (!review || review.rows.some((r) => r.state === "Issue")) && (
                  <button
                    type="button"
                    className="lt-button lt-primary"
                    onClick={() => void submit("preview")}
                  >
                    {busy ? "Checking…" : "Preview changes"}
                  </button>
                )}
              {review &&
                !review.rows.some((r) => r.state === "Issue") &&
                changeCount > 0 && (
                  <button
                    type="button"
                    className="lt-button lt-primary"
                    onClick={() => void submit("apply")}
                  >
                    {busy ? "Saving…" : "Confirm import"}
                  </button>
                )}
              <button
                type="button"
                className="lt-button lt-secondary"
                onClick={close}
              >
                Close
              </button>
            </div>
          </fieldset>
        </MvpModal>
      )}
    </div>
  );
}
