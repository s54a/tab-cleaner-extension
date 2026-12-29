import { getDomain } from "@tab-cleaner/core";
import { useState } from "react";

import { isSafeFaviconUrl } from "@/lib/utils";

const faviconMemoryCache = new Map<string, string>();

const MONOGRAM_COLORS = [
  "#c4302b",
  "#2f6f4e",
  "#3b5998",
  "#8b5a2b",
  "#5a4b81",
  "#2c6e7a",
  "#b3472d",
  "#4e5d6c",
];

function monogramColor(domain: string): string {
  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = (hash * 31 + domain.charCodeAt(i)) | 0;
  }
  return MONOGRAM_COLORS[Math.abs(hash) % MONOGRAM_COLORS.length] ?? "#4e5d6c";
}

interface SiteFaviconProps {
  url: string;
  favIconUrl?: string;
}

/**
 * Resolves a site icon via:
 * saved favIconUrl -> Google S2 -> DuckDuckGo ip3 -> deterministic domain monogram.
 */
export function SiteFavicon({ url, favIconUrl }: SiteFaviconProps) {
  const domain = getDomain(url);
  const sources: string[] = [];
  if (isSafeFaviconUrl(favIconUrl)) sources.push(favIconUrl);
  if (domain && domain !== "other") {
    sources.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`);
    sources.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`);
  }

  const cached = domain ? faviconMemoryCache.get(domain) : undefined;
  const [stage, setStage] = useState(0);
  const [failedCache, setFailedCache] = useState(false);

  const src = cached && !failedCache ? cached : sources[stage];

  if (!src) {
    return (
      <span
        aria-hidden="true"
        style={{ backgroundColor: monogramColor(domain) }}
        className="inline-grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[4px] font-mono text-[10px] font-bold text-white uppercase"
      >
        {(domain[0] || "?").toUpperCase()}
      </span>
    );
  }

  return (
    <span className="inline-grid h-[18px] w-[18px] shrink-0 place-items-center overflow-hidden rounded-[3px]">
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        className="h-4 w-4 rounded-[2px] object-contain"
        onLoad={(e) => {
          if (domain) {
            faviconMemoryCache.set(domain, e.currentTarget.currentSrc || e.currentTarget.src);
          }
        }}
        onError={() => {
          if (cached && !failedCache) {
            setFailedCache(true);
            return;
          }
          setStage((s) => s + 1);
        }}
      />
    </span>
  );
}
