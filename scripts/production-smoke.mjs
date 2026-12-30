#!/usr/bin/env node
// production-smoke.mjs — P7-04 production smoke test.
//
// Runs the acceptance criterion for the deployment task against any deployed
// CodeLap environment (Vercel production URL, preview URL, or a locally
// started `next start`). Every check is public and unauthenticated: guests
// must see public content, guests must be kept out of private areas, the
// API must reject unknown resources gracefully (404, never 500), and the
// health probe must report a live database — the single check that proves
// the runtime env vars are wired correctly on the deployment.
//
// Usage:
//   node scripts/production-smoke.mjs https://your-app.vercel.app
//   BASE_URL=https://your-app.vercel.app npm run smoke:prod
//   node scripts/production-smoke.mjs http://localhost:3000 --json
//
// Exit code: 0 when every check passes, 1 otherwise (CI-friendly).

import process from "node:process";

const DEFAULT_TIMEOUT_MS = 15_000;

// ---------------------------------------------------------------------------
// CLI parsing
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const options = { baseUrl: process.env.BASE_URL, timeout: DEFAULT_TIMEOUT_MS, json: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") options.json = true;
    else if (arg === "--timeout") {
      const value = Number(argv[++i]);
      if (!Number.isFinite(value) || value <= 0) usageError(`--timeout expects a positive number`);
      options.timeout = value;
    } else if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else positional.push(arg);
  }
  if (positional.length > 1) usageError(`unexpected extra argument: ${positional[1]}`);
  if (positional.length === 1) options.baseUrl = positional[0];
  if (!options.baseUrl) usageError("no base URL given (positional argument or BASE_URL env)");
  options.baseUrl = normalizeBaseUrl(options.baseUrl);
  return options;
}

function usageError(message) {
  process.stderr.write(`production-smoke: ${message}\n\n`);
  printUsage();
  process.exit(2);
}

function printUsage() {
  process.stdout.write(`Usage: node scripts/production-smoke.mjs <base-url> [--json] [--timeout ms]

Arguments:
  base-url          Deployed application origin, e.g. https://your-app.vercel.app
                    (falls back to the BASE_URL environment variable)

Options:
  --json            Print a machine-readable JSON summary as the final line
  --timeout ms      Per-request timeout in milliseconds (default ${DEFAULT_TIMEOUT_MS})
`);
}

function normalizeBaseUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    usageError(`"${raw}" is not a valid URL (include the protocol, e.g. https://...)`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    usageError(`protocol must be http or https, got "${url.protocol}"`);
  }
  return url.origin;
}

// ---------------------------------------------------------------------------
// HTTP helper
// ---------------------------------------------------------------------------

async function request(baseUrl, path, { timeout, redirect = "follow" }) {
  const started = Date.now();
  const response = await fetch(`${baseUrl}${path}`, {
    redirect,
    signal: AbortSignal.timeout(timeout),
    headers: { "user-agent": "codelap-production-smoke/1.0" },
  });
  return { response, ms: Date.now() - started };
}

async function readBody(response, limitBytes = 2_000_000) {
  const text = await response.text();
  return text.length > limitBytes ? text.slice(0, limitBytes) : text;
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

function ok(name, detail, ms) {
  return { name, passed: true, detail, ms };
}

function fail(name, detail, ms) {
  return { name, passed: false, detail, ms };
}

async function checkHealth(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/api/health", { timeout });
  let payload = null;
  try {
    payload = await response.clone().json();
  } catch {
    /* non-JSON body */
  }
  if (response.status === 200 && payload?.status === "ok" && payload?.db === "up") {
    return ok("health", `GET /api/health → 200 {status:"ok", db:"up"}`, ms);
  }
  return fail(
    "health",
    `GET /api/health → ${response.status} ${JSON.stringify(payload)}` +
      " — the deployment is up but env vars / database wiring is broken (see docs/DEPLOYMENT.md §4-5)",
    ms,
  );
}

async function checkLocalizedHome(baseUrl, locale, title, dir, timeout) {
  const { response, ms } = await request(baseUrl, `/${locale}`, { timeout });
  const body = response.ok ? await readBody(response) : "";
  if (response.status === 200 && body.includes(title) && body.includes(`dir="${dir}"`)) {
    return ok(`home-${locale}`, `GET /${locale} → 200, hero + dir="${dir}"`, ms);
  }
  return fail(
    `home-${locale}`,
    `GET /${locale} → ${response.status}; title ${body.includes(title) ? "found" : "MISSING"}, dir="${dir}" ${body.includes(`dir="${dir}"`) ? "found" : "MISSING"}`,
    ms,
  );
}

async function checkCatalog(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/en/courses", { timeout });
  const body = response.ok ? await readBody(response) : "";
  if (response.status === 200 && /href="\/en\/courses\/[a-z0-9-]+"/.test(body)) {
    return ok("catalog", "GET /en/courses → 200 with course links", ms);
  }
  return fail(
    "catalog",
    `GET /en/courses → ${response.status}; course links ${/href="\/en\/courses\//.test(body) ? "found" : "MISSING"}`,
    ms,
  );
}

async function checkCourseDetailsFromSitemap(baseUrl, timeout, sitemapXml) {
  const match = sitemapXml.match(/<loc>([^<]+\/en\/courses\/[a-z0-9-]+)<\/loc>/);
  if (!match)
    return fail("course-details", "no course URL found in sitemap.xml (is the catalog seeded?)", 0);
  const coursePath = new URL(match[1]).pathname;
  const { response, ms } = await request(baseUrl, coursePath, { timeout });
  const body = response.ok ? await readBody(response) : "";
  const hasJsonLd = body.includes('"@type":"Course"') || body.includes('"@type": "Course"');
  if (response.status === 200 && hasJsonLd) {
    return ok("course-details", `GET ${coursePath} → 200 with Course JSON-LD`, ms);
  }
  return fail(
    "course-details",
    `GET ${coursePath} → ${response.status}; Course JSON-LD ${hasJsonLd ? "found" : "MISSING"}`,
    ms,
  );
}

async function checkPricing(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/en/pricing", { timeout });
  return response.status === 200
    ? ok("pricing", "GET /en/pricing → 200", ms)
    : fail("pricing", `GET /en/pricing → ${response.status}`, ms);
}

async function checkLoginNoindex(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/en/login", { timeout });
  const body = response.ok ? await readBody(response) : "";
  const noindex = body.includes("noindex");
  return response.status === 200 && noindex
    ? ok("login-noindex", "GET /en/login → 200 with noindex", ms)
    : fail(
        "login-noindex",
        `GET /en/login → ${response.status}; noindex ${noindex ? "found" : "MISSING"}`,
        ms,
      );
}

async function checkRobots(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/robots.txt", { timeout });
  const body = response.ok ? await response.text() : "";
  const disallows = /Disallow: \/(api\/|\*\/admin|\*\/learn|\*\/dashboard)/.test(body);
  const sitemapPointer = /Sitemap: .*\/sitemap\.xml/.test(body);
  if (response.status === 200 && disallows && sitemapPointer) {
    return ok("robots", "GET /robots.txt → 200; private areas disallowed, sitemap linked", ms);
  }
  return fail(
    "robots",
    `GET /robots.txt → ${response.status}; disallows ${disallows ? "ok" : "MISSING"}, sitemap link ${sitemapPointer ? "ok" : "MISSING"}`,
    ms,
  );
}

function checkSitemap(response, xml, ms) {
  const isUrlset = xml.includes("<urlset");
  const entryCount = (xml.match(/<loc>/g) ?? []).length;
  const hasAlternates = /rel="alternate"/.test(xml);
  if (response.status === 200 && isUrlset && entryCount >= 6 && hasAlternates) {
    return ok("sitemap", `GET /sitemap.xml → 200, ${entryCount} <loc> entries with hreflang`, ms);
  }
  return fail(
    "sitemap",
    `GET /sitemap.xml → ${response.status}; urlset ${isUrlset ? "ok" : "MISSING"}, ${entryCount} entries (need ≥6), hreflang ${hasAlternates ? "ok" : "MISSING"}`,
    ms,
  );
}

async function checkHeroSvg(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/images/edura-student.svg", { timeout });
  const type = response.headers.get("content-type") ?? "";
  if (response.status === 200 && type.includes("image/svg+xml")) {
    return ok("hero-svg", "GET /images/edura-student.svg → 200 image/svg+xml", ms);
  }
  return fail("hero-svg", `GET /images/edura-student.svg → ${response.status} (${type})`, ms);
}

async function checkGuestRedirect(baseUrl, path, timeout) {
  const { response, ms } = await request(baseUrl, path, { timeout, redirect: "manual" });
  const location = response.headers.get("location") ?? "";
  const redirected = response.status >= 300 && response.status < 400;
  if (redirected && location.includes("login")) {
    return ok(
      `guest-guard${path.replace(/\//g, "-")}`,
      `GET ${path} → ${response.status} redirect to login (guest kept out)`,
      ms,
    );
  }
  if (response.status === 0) {
    // Opaque redirect (runtime spec filtering) — follow the chain instead.
    const followed = await request(baseUrl, path, { timeout });
    if (followed.response.ok || followed.response.redirected) {
      const finalUrl = followed.response.url;
      if (finalUrl.includes("login")) {
        return ok(
          `guest-guard${path.replace(/\//g, "-")}`,
          `GET ${path} → redirect chain ending at login (guest kept out)`,
          followed.ms,
        );
      }
    }
    return fail(
      `guest-guard${path.replace(/\//g, "-")}`,
      `GET ${path} → redirect did not land on the login page (${finalUrl ?? "unresolved"})`,
      ms,
    );
  }
  return fail(
    `guest-guard${path.replace(/\//g, "-")}`,
    `GET ${path} → ${response.status} ${redirected ? `location="${location}"` : "(not a redirect — private page exposed?)"}`,
    ms,
  );
}

async function checkCertificate404(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/api/certificates/CODELAP-SMOKE-404/pdf", {
    timeout,
  });
  if (response.status === 404) {
    return ok("cert-pdf-404", "GET /api/certificates/CODELAP-SMOKE-404/pdf → 404 (graceful)", ms);
  }
  return fail("cert-pdf-404", `expected 404 for unknown certificate, got ${response.status}`, ms);
}

async function checkVerify404(baseUrl, timeout) {
  const { response, ms } = await request(baseUrl, "/en/verify/CODELAP-SMOKE-404", { timeout });
  if (response.status === 404) {
    return ok("verify-404", "GET /en/verify/CODELAP-SMOKE-404 → 404 (graceful)", ms);
  }
  return fail(
    "verify-404",
    `expected 404 for unknown verification code, got ${response.status}`,
    ms,
  );
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

async function main() {
  const { baseUrl, timeout, json } = parseArgs(process.argv.slice(2));
  if (!json) {
    process.stdout.write(
      `CodeLap production smoke test\nBase URL: ${baseUrl}\nTimeout:   ${timeout} ms per request\n\n`,
    );
  }

  const results = [];
  let fatal = null;

  try {
    results.push(await checkHealth(baseUrl, timeout));
    results.push(
      await checkLocalizedHome(baseUrl, "en", "Learn new skills, your way", "ltr", timeout),
    );
    results.push(
      await checkLocalizedHome(baseUrl, "ar", "تعلّم مهارات جديدة بطريقتك", "rtl", timeout),
    );
    results.push(await checkCatalog(baseUrl, timeout));

    const sitemap = await request(baseUrl, "/sitemap.xml", { timeout });
    const sitemapXml = sitemap.response.ok ? await sitemap.response.text() : "";
    results.push(checkSitemap(sitemap.response, sitemapXml, sitemap.ms));
    results.push(await checkCourseDetailsFromSitemap(baseUrl, timeout, sitemapXml));

    results.push(await checkPricing(baseUrl, timeout));
    results.push(await checkLoginNoindex(baseUrl, timeout));
    results.push(await checkRobots(baseUrl, timeout));
    results.push(await checkHeroSvg(baseUrl, timeout));
    results.push(await checkGuestRedirect(baseUrl, "/en/admin", timeout));
    results.push(await checkGuestRedirect(baseUrl, "/en/dashboard", timeout));
    results.push(await checkCertificate404(baseUrl, timeout));
    results.push(await checkVerify404(baseUrl, timeout));
  } catch (error) {
    fatal = error instanceof Error ? error.message : String(error);
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  const totalMs = results.reduce((sum, r) => sum + (r.ms ?? 0), 0);

  if (!json) {
    const width = Math.max(...results.map((r) => r.name.length)) + 2;
    for (const r of results) {
      const line = `${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}${r.detail}  (${r.ms} ms)`;
      process.stdout.write(`${line}\n`);
    }
    process.stdout.write("\n");
    if (fatal) process.stdout.write(`ERROR  runner aborted: ${fatal}\n\n`);
    process.stdout.write(
      `${passed}/${results.length} checks passed` +
        (failed === 0 && !fatal
          ? " — production smoke test PASSES ✅"
          : " — see FAIL/ERROR lines above") +
        `  ·  total request time ${totalMs} ms` +
        "\n",
    );
  } else {
    const summary = {
      baseUrl,
      passed,
      failed: failed + (fatal ? 1 : 0),
      total: results.length + (fatal ? 1 : 0),
      fatal: fatal ?? null,
      checks: results.map((r) => ({ name: r.name, passed: r.passed, detail: r.detail, ms: r.ms })),
      totalMs,
    };
    process.stdout.write(`${JSON.stringify(summary)}\n`);
  }

  process.exit(failed === 0 && !fatal ? 0 : 1);
}

main().catch((error) => {
  process.stderr.write(
    `production-smoke: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
