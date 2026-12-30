import type { MetadataRoute } from "next";

import { buildRobots, siteUrl } from "@/lib/seo";

/** robots.txt (P7-03): public content crawlable, private areas excluded. */
export default function robots(): MetadataRoute.Robots {
  return buildRobots(siteUrl());
}
