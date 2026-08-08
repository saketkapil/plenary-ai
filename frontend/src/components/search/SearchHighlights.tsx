/**
 * components/search/SearchHighlights.tsx
 * Renders text with query terms highlighted. Pure presentation. Memoised.
 */
import React, { memo } from "react";

export interface SearchHighlightsProps {
  readonly text: string;
  readonly terms: readonly string[];
}

function SearchHighlightsInner({ text, terms }: SearchHighlightsProps) {
  if (!terms.length) return <span>{text}</span>;

  const pattern = new RegExp(
    `(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "gi"
  );
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, i) =>
        pattern.test(part) ? (
          <mark key={i} className="rounded-sm bg-amber-100 px-0.5 not-italic text-amber-900">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

const SearchHighlights = memo(SearchHighlightsInner);
SearchHighlights.displayName = "SearchHighlights";
export default SearchHighlights;
