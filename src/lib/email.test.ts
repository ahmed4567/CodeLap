import { describe, expect, it } from "vitest";

import { buildResetEmail, escapeHtml } from "@/lib/email";

describe("escapeHtml", () => {
  it("escapes all five HTML-significant characters", () => {
    expect(escapeHtml(`a&b<c>d"e'f`)).toBe("a&amp;b&lt;c&gt;d&quot;e&#39;f");
  });

  it("leaves plain text untouched", () => {
    expect(escapeHtml("CodeLap — UI/UX Design")).toBe("CodeLap — UI/UX Design");
  });

  it("defuses a full injection payload", () => {
    const payload = `<script>alert("x")</script>`;
    expect(escapeHtml(payload)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  });

  it("neutralizes attribute-context quotes", () => {
    // A URL inside href="..." must not be able to break out of the attribute.
    expect(escapeHtml(`http://x" onmouseover="alert(1)`)).toBe(
      "http://x&quot; onmouseover=&quot;alert(1)",
    );
  });
});

describe("buildResetEmail (P7-02 escaping)", () => {
  it("escapes a crafted reset URL in both the href and the body", () => {
    const evil = `http://x/"><script>alert(1)</script>`;
    const { html } = buildResetEmail(evil, "en");
    expect(html).not.toContain(`"><script>`);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    // The href attribute itself is intact around the escaped URL.
    expect(html).toContain(`href="${escapeHtml(evil)}"`);
  });

  it("still renders the plain URLs untouched for benign links", () => {
    const url = "http://localhost:3000/en/reset-password?token=abc";
    const { html } = buildResetEmail(url, "en");
    expect(html).toContain(`href="${url}"`);
    expect(html).toContain(`>${url}</p>`);
  });

  it("builds both locales without leaving raw interpolation points", () => {
    const url = "http://localhost:3000/en/reset-password?token=abc";
    for (const locale of ["en", "ar"] as const) {
      const { html } = buildResetEmail(url, locale);
      expect(html).toContain(`href="${url}"`);
      expect(html).not.toContain("undefined");
    }
  });
});
