import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // react-pdf must stay outside the server bundle: its reconciler needs the
  // full React build, while the RSC layer resolves `react` with the
  // react-server condition (missing the client internals it reads).
  serverExternalPackages: ["@react-pdf/renderer"],
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
export default withNextIntl(nextConfig);
