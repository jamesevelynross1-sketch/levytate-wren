"use client";
import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";

export function PlatformVerification() {
  const [factor,setFactor] = useState<{factorId:string;secret:string|null;qr:string|null}|null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [code,setCode] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function submit(event:FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/levytate-auth/platform-verification",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify(factor ? {action:"verify",factorId:factor.factorId,code} : {action:"begin"}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Verification failed.");
      if (factor) window.location.replace("/app?module=Home");
      else setFactor(result);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Try again."); }
    finally { setBusy(false); }
  }
  return <main className="grid min-h-screen place-items-center bg-[#f4f8f7] px-5 py-12 text-[#102c3d]">
    <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-3xl border border-[#102c3d]/10 bg-white p-8 shadow-lg">
      <ShieldCheck className="text-[#087c73]" aria-hidden="true" size={30} />
      <h1 className="text-2xl font-semibold tracking-tight">Verify administrator access</h1>
      {factor?.qr && <div className="space-y-4">
        <p>Open your authenticator app, choose <strong>Add account</strong> and scan this QR code.</p>
        <div className="mx-auto w-fit max-w-full rounded-xl border border-[#102c3d]/10 bg-white p-1">
          <Image unoptimized loading="eager" alt="LevyTate authenticator setup QR code" width={256} height={256} src={factor.qr} className="h-auto max-w-full" />
        </div>
        <details className="text-sm"><summary className="cursor-pointer font-medium text-[#087c73]">Can’t scan? Enter a setup key</summary>
          <p className="mt-2">Choose a time-based key in your authenticator.</p>
          <code className="mt-2 block select-all break-all rounded-xl bg-[#f4f8f7] p-3">{factor.secret}</code>
        </details>
      </div>}
      {!factor && <p>Use your authenticator to open client administration.</p>}
      {factor && <label className="block font-medium">Six-digit code<input className="mt-2 block w-full rounded-xl border p-3 tracking-widest" value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,"").slice(0,6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>}
      {error && <p role="alert" className="text-sm text-[#a0394a]">{error}</p>}
      <button disabled={busy || !ready} className="min-h-11 w-full rounded-full bg-[#102c3d] px-5 font-semibold text-white disabled:opacity-60">{busy?"Verifying…":factor?"Verify and open administration":"Continue with authenticator"}</button>
      <a className="block text-center text-sm text-[#087c73]" href="/login">Return to sign-in</a>
    </form>
  </main>;
}
