export async function waitForCapturedLink(mailpit, email, appOrigin, after, providerOrigin, expectedType) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const list = await fetch(`${mailpit}/api/v1/messages`).then((response) => response.json());
    const message = list.messages?.find((item) => item.To?.some((to) => to.Address === email) && new Date(item.Created).getTime() >= after - 1000);
    if (message) {
      const detail = await fetch(`${mailpit}/api/v1/message/${message.ID}`).then((response) => response.json());
      const links = [...`${detail.HTML ?? ""}\n${detail.Text ?? ""}`.matchAll(/https?:\/\/[^\s<>"']+/g)].map((match) => match[0].replaceAll("&amp;", "&"));
      // Match only the expected callback shape and exact local origins.
      const link = links.find((candidate) => {
        try {
          const url = new URL(candidate);
          if (expectedType && url.searchParams.get("type") !== expectedType) return false;
          if (providerOrigin) return url.origin === providerOrigin && url.pathname === "/auth/v1/verify"
            && url.searchParams.get("redirect_to") === appOrigin + "/levytate/auth/callback" && url.searchParams.has("token");
          return url.origin === appOrigin && url.pathname === "/levytate/auth/callback" && url.searchParams.has("token_hash");
        }
        catch { return false; }
      });
      if (link) return link;
      if (!expectedType) throw new Error("Captured email lacks the approved app callback template");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Sign-in email was not captured locally");
}
