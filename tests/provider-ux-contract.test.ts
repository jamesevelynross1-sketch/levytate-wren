import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ProviderAppShell } from "@/components/levytate-provider/ProviderAppShell";

describe("provider workspace UX contract", () => {
  it("presents a consistent five-destination workspace with an active section", () => {
    const html=renderToStaticMarkup(createElement(ProviderAppShell,{
      providerName:"Northstar Learning Partner · Demo",
      memberRole:"Provider Admin",
      active:"applications",
      title:"Applications",
      description:"Review current applications.",
      children:createElement("p",null,"Current referrals"),
    }));
    expect(html).toContain("Provider main navigation");
    expect(html).toContain("Provider mobile navigation");
    expect(html).toContain("Overview");
    expect(html).toContain("Programmes");
    expect(html).toContain("Applications");
    expect(html).toContain("Learners");
    expect(html).toContain("Resources");
    expect(html).toContain("aria-current=\"page\"");
    expect(html).toContain("Northstar Learning Partner");
    expect(html).toContain("Provider Admin");
    expect(html).toContain("Current referrals");
    expect(html).toContain("/api/levytate-provider/logout");
  });

  it("never links a provider to unenabled collaboration modules", () => {
    const html=renderToStaticMarkup(createElement(ProviderAppShell,{
      providerName:"Authorised provider",
      memberRole:"Provider User",
      active:"learners",
      title:"Learners",
      description:"Programme progress.",
      collaborationAvailable:false,
      children:createElement("div",null,"Secure delivery workspace"),
    }));
    expect(html).toContain('href="/levytate/provider/delivery"');
    expect(html).not.toContain('href="/levytate/provider/collaboration"');
    expect(html).not.toContain('href="/levytate/provider/collaboration?tab=handoffs"');
  });

  it("keeps programme editing progressive and the five views connected to their existing routes",()=>{
    const workspace=readFileSync(new URL("../components/levytate-provider/ProviderCollaborationWorkspace.tsx",import.meta.url),"utf8");
    const delivery=readFileSync(new URL("../components/levytate-provider/ProviderDeliveryWorkspace.tsx",import.meta.url),"utf8");
    const css=readFileSync(new URL("../app/levytate/design-system.css",import.meta.url),"utf8");
    const page=readFileSync(new URL("../app/levytate/provider/collaboration/page.tsx",import.meta.url),"utf8");
    expect(workspace).toContain("Delivery, outcomes &amp; support");
    expect(workspace).toContain("Brochures &amp; resources");
    expect(workspace).toContain("toListDrafts");
    expect(workspace).toContain("Submit for review");
    expect(workspace).toContain("Send response");
    expect(delivery).toContain("Retry the same update");
    expect(delivery).toContain("Assigned learners");
    expect(delivery).toContain("Submit for employer review");
    expect(page).toContain("key={view}");
    expect(css).toContain(".lt-provider__mobile-nav");
    expect(css).toContain("@media (min-width:1024px)");
  });
});
