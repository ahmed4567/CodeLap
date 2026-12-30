import { serializeJsonLd } from "@/lib/seo";

/**
 * Renders one JSON-LD block (P7-03). Server-only, zero client JavaScript.
 * The payload is serialized by `serializeJsonLd`, which escapes angle
 * brackets so nothing can break out of the script element.
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
