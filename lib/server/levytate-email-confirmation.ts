import "server-only";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

// No application scripts, third-party assets, analytics, PWA or storage run on
// the fragment landing page. Scrub the address before the page can navigate.
const script = `
const proof = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, "", location.pathname);
document.addEventListener("DOMContentLoaded", () => {
  const form = document.querySelector("form");
  const status = document.getElementById("status");
  const type = proof.get("type");
  const hashed = proof.get("token_hash");
  const access = proof.get("access_token");
  const refresh = proof.get("refresh_token");
  if (proof.has("error") || !["invite","email","magiclink","signup"].includes(type) || !(hashed || (access && refresh))) {
    status.textContent = "This link is incomplete or has expired. Request a fresh sign-in link.";
    return;
  }
  form.hidden = false;
  status.textContent = "Confirm the email address that received this link.";
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = "Confirming your email…";
    try {
      const credentials = hashed ? {tokenHash:hashed,type} : {access,refresh};
      const response = await fetch(location.pathname, {
        method:"POST", credentials:"same-origin", redirect:"error", cache:"no-store",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...credentials,email:form.elements.email.value.trim()})
      });
      const result = await response.json();
      if (response.ok && typeof result.destination === "string" && result.destination.startsWith("/") && !result.destination.startsWith("//")) {
        location.replace(result.destination);
        return;
      }
      status.textContent = result.message || "Request a fresh sign-in link to continue.";
    } catch {
      status.textContent = "The connection was interrupted. Try again or request a fresh link.";
    }
    button.disabled = false;
  });
});`;

export function confirmationPage() {
  const nonce = randomBytes(18).toString("base64");
  const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirm your email | LevyTate</title>
<script nonce="${nonce}">${script}</script><style nonce="${nonce}">*{box-sizing:border-box}body{margin:0;background:#f4f8f7;color:#102c3d;font:16px/1.55 system-ui,sans-serif;display:grid;min-height:100svh;place-items:center;padding:24px}main{width:min(100%,430px);background:white;border:1px solid #d9e4e3;border-radius:24px;padding:clamp(24px,5vw,40px)}header{color:#08776e;font-weight:700}h1{font-size:28px;line-height:1.2}label{font-weight:600}input,button{width:100%;font:inherit;padding:12px 16px;margin:6px 0 14px;border-radius:12px}input{border:1px solid #889d9f}button{background:#123d46;color:white;border:0;font-weight:650;cursor:pointer}button:disabled{opacity:.65}a{color:#126865}p{min-height:2em}</style></head>
<body><main><header>LevyTate</header><h1>Confirm your email</h1><p id="status" role="status">Preparing your sign-in…</p><form hidden><label for="email">Invited email address</label><input id="email" name="email" type="email" autocomplete="email" required maxlength="254"><button type="submit">Continue securely</button></form><noscript>Enable JavaScript to confirm this email link.</noscript><a href="/login">Request a fresh sign-in link</a></main></body></html>`;
  return new NextResponse(html, {headers:{
    "Content-Type":"text/html; charset=utf-8", "Cache-Control":"private, no-store, max-age=0", "Referrer-Policy":"no-referrer",
    "X-Content-Type-Options":"nosniff", "X-Robots-Tag":"noindex, nofollow", "X-Frame-Options":"DENY",
    "Content-Security-Policy":`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  }});
}
