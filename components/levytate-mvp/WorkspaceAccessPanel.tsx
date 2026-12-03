"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { ClientWorkspaceUser } from "@/lib/server/levytate-client-workspace-admin";
import type { MvpUserRole } from "@/lib/levytate/mvp/rbac";
import { MvpPanel } from "@/components/levytate-mvp/MvpUi";
import { useMvpWorkspace } from "@/components/levytate-mvp/MvpWorkspaceStore";
import { authenticatedClientFetch, type ClientIdentity } from "@/lib/levytate/client-session";

function useMountedAccount() {
  const { meta } = useMvpWorkspace();
  const identity = useRef<ClientIdentity | null>(null);
  if (!identity.current && meta?.userEmail && meta.organisationId) identity.current = { email: meta.userEmail, organisationId: meta.organisationId };
  return identity.current;
}

export function InvitationControls({ user, endpoint, onChanged, onError }: { user: ClientWorkspaceUser; endpoint: string; onChanged: (user: ClientWorkspaceUser) => void; onError: (message: string) => void }) {
  const identity = useMountedAccount();
  const [busy, setBusy] = useState(false);
  const retry = useRef<{ requestId: string; expectedGeneration: number } | null>(null);
  async function send() {
    if (busy || !identity) return;
    setBusy(true); onError("");
    retry.current ??= { requestId: crypto.randomUUID(), expectedGeneration: user.invitationGeneration };
    try {
      const response = await authenticatedClientFetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "invite_user", userId: user.id, ...retry.current }) }, identity);
      const payload = await response.json() as { user?: ClientWorkspaceUser; message?: string };
      if (!response.ok || !payload.user) {
        if (response.status === 409) retry.current = null;
        throw new Error(payload.message || "Invitation outcome could not be confirmed. Refresh or retry this request.");
      }
      retry.current = null;
      onChanged(payload.user);
    } catch (error) { onError(error instanceof Error ? error.message : "Invitation outcome could not be confirmed."); }
    finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={busy || !identity} onClick={() => void send()} className="min-h-11 rounded-full bg-[#102c3d] px-4 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Sending…" : retry.current ? "Retry invitation request" : user.invitationGeneration ? "Send new invitation" : "Send invitation"}</button>
    <span className="text-xs text-[#102c3d]/70" role="status">Link: {user.invitationStatus.replaceAll("_", " ")} · Email: {user.deliveryStatus === "accepted" ? "provider accepted; delivery unconfirmed" : user.deliveryStatus.replaceAll("_", " ")}</span>
  </div>;
}

export function WorkspaceAccessPanel() {
  const identity = useMountedAccount();
  const email = identity?.email;
  const organisationId = identity?.organisationId;
  const endpoint = "/api/levytate-workspace/invitations";
  const [users, setUsers] = useState<ClientWorkspaceUser[]>([]);
  const [roles, setRoles] = useState<MvpUserRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({ displayName: "", email: "", role: "Employee" });
  const formId = useId();
  const [preparePending, setPreparePending] = useState(false);
  const prepareRetry = useRef<(typeof draft & { requestId: string }) | null>(null);
  const revokeRetry = useRef(new Map<string, { requestId: string; expectedGeneration: number; role: MvpUserRole }>());
  const load = useCallback(async () => {
    if (!email || !organisationId) return false;
    setLoading(true); setError("");
    try {
      const response = await authenticatedClientFetch(endpoint, {}, { email, organisationId });
      const payload = await response.json() as { users?: ClientWorkspaceUser[]; roles?: MvpUserRole[]; message?: string };
      if (!response.ok) throw new Error(payload.message || "Workspace access could not be loaded.");
      setUsers(payload.users ?? []); setRoles(payload.roles ?? []);
      return true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace access could not be loaded."); return false; }
    finally { setLoading(false); }
  }, [email, organisationId]);
  useEffect(() => { void load(); }, [load]);
  const changed = (user: ClientWorkspaceUser) => setUsers((current) => current.map((candidate) => candidate.id === user.id ? user : candidate));
  async function prepare(event?: FormEvent) {
    event?.preventDefault(); if (busy || !email || !organisationId) return; setBusy("prepare"); setError("");
    prepareRetry.current ??= { ...draft, requestId: crypto.randomUUID() };
    setPreparePending(true);
    try {
      const response = await authenticatedClientFetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "provision_user", ...prepareRetry.current }) }, { email, organisationId });
      const payload = await response.json() as { user?: ClientWorkspaceUser; message?: string };
      if (!response.ok || !payload.user) throw new Error(payload.message || "Access could not be prepared.");
      setUsers((current) => [...current.filter((user) => user.id !== payload.user!.id), payload.user!]); setDraft({ displayName: "", email: "", role: "Employee" }); prepareRetry.current = null; setPreparePending(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Access could not be prepared."); }
    finally { setBusy(""); }
  }
  async function inspectPreparedAccess() {
    if (await load()) { prepareRetry.current = null; setPreparePending(false); }
  }
  async function revoke(user: ClientWorkspaceUser) {
    if (busy || !email || !organisationId) return;
    setBusy(user.id); setError("");
    if (!revokeRetry.current.has(user.id)) revokeRetry.current.set(user.id, { requestId: crypto.randomUUID(), expectedGeneration: user.invitationGeneration, role: user.role });
    try {
      const response = await authenticatedClientFetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke_user", userId: user.id, ...revokeRetry.current.get(user.id) }) }, { email, organisationId });
      const payload = await response.json() as { user?: ClientWorkspaceUser; message?: string };
      if (!response.ok || !payload.user) {
        if (response.status === 409) revokeRetry.current.delete(user.id);
        throw new Error(payload.message || "Access revocation could not be confirmed. Retry the same request.");
      }
      revokeRetry.current.delete(user.id);
      changed(payload.user);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Access revocation could not be confirmed."); }
    finally { setBusy(""); }
  }
  return <MvpPanel title="Individual account access" eyebrow="Invitations" actions={<button type="button" onClick={() => void load()} disabled={loading || Boolean(busy)} className="min-h-11 rounded-full px-4 text-xs font-semibold ring-1 ring-[#102c3d]/20">Refresh access</button>}>
    <p className="mb-4 text-sm leading-6 text-[#102c3d]/70">Create People records first for Employees and Line Managers. Preparing access sends no email; use Send invitation to request an individual secure sign-in link. Provider acceptance is separate from inbox delivery.</p>
    {error ? <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    {preparePending && !busy ? <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><p>Account preparation was not confirmed. Retry the original request unchanged, or inspect the saved accounts before editing this form.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={loading} onClick={() => void prepare()} className="min-h-11 rounded-full px-4 font-semibold ring-1 ring-current">Retry account preparation</button><button type="button" disabled={loading} onClick={() => void inspectPreparedAccess()} className="min-h-11 rounded-full px-4 font-semibold">Inspect saved accounts</button></div></div> : null}
    {loading ? <p role="status">Loading account access…</p> : <>
      <form aria-label="Prepare individual account" onSubmit={(event) => void prepare(event)}><fieldset disabled={Boolean(busy) || preparePending} className="lt-form-grid mb-5 grid min-w-0 gap-3 rounded-xl border p-4 sm:grid-cols-2">
        <div className="lt-form-field grid min-w-0 gap-1.5"><label htmlFor={`${formId}-name`} className="lt-field-label text-sm">Name</label><input id={`${formId}-name`} required maxLength={160} value={draft.displayName} onChange={(event) => setDraft({ ...draft, displayName: event.target.value })} className="lt-control min-h-11 min-w-0 w-full px-3 text-sm" /></div>
        <div className="lt-form-field grid min-w-0 gap-1.5"><label htmlFor={`${formId}-email`} className="lt-field-label text-sm">Work email</label><input id={`${formId}-email`} required type="email" maxLength={254} value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} className="lt-control min-h-11 min-w-0 w-full px-3 text-sm" /></div>
        <div className="lt-form-field grid min-w-0 gap-1.5"><label htmlFor={`${formId}-role`} className="lt-field-label text-sm">Account role</label><select id={`${formId}-role`} value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })} className="lt-control min-h-11 min-w-0 w-full px-3 text-sm">{roles.map((role) => <option key={role}>{role}</option>)}</select></div>
        <div className="lt-form-field grid min-w-0 gap-1.5"><span className="lt-field-label" aria-hidden="true" /><button type="submit" disabled={Boolean(busy)} className="lt-button lt-primary">{busy === "prepare" ? "Preparing…" : "Prepare account"}</button></div>
      </fieldset></form>
      <div className="grid min-w-0 grid-cols-1 gap-3">{users.map((user) => <article key={user.id} className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border p-4">
        <div className="min-w-0"><p className="break-words font-semibold">{user.displayName || user.email}</p><p className="break-all text-sm text-[#102c3d]/70">{user.email} · {user.role} · {user.active ? "Access active" : "Access inactive"}</p></div>
        <InvitationControls user={user} endpoint={endpoint} onChanged={changed} onError={setError} />
        {user.active || user.invitationStatus === "sending" ? <button type="button" disabled={Boolean(busy)} onClick={() => void revoke(user)} className="min-h-11 justify-self-start rounded-full px-4 text-xs font-semibold text-red-800 ring-1 ring-red-200">Revoke account access</button> : null}
      </article>)}</div>
    </>}
  </MvpPanel>;
}
