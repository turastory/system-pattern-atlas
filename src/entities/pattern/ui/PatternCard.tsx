import { Link } from "react-router";

import { useLocale } from "@/shared/i18n/locale";
import { Highlight } from "@/shared/ui/Highlight";

import {
  patternHeadword,
  patternPath,
  patternSecondaryName,
  type Pattern,
} from "@/entities/pattern/model/pattern";
import { ThumbnailFrame } from "@/entities/pattern/ui/ThumbnailFrame";

export interface PatternCardProps {
  readonly pattern: Pattern;
  /** Current search text; matching parts of the name and summary are highlighted. */
  readonly query?: string;
  /** Catalog search string to restore when the user comes back from the detail page. */
  readonly returnSearch?: string;
  /** Level of the headword heading, one below the list it sits in. */
  readonly headingLevel?: 3 | 4;
}

/**
 * Dictionary-style catalog row without a card: the looping thumbnail on the left, then the
 * serif headword with its English term and the one-line summary. The whole
 * row is one link.
 */
export function PatternCard({
  pattern,
  query = "",
  returnSearch,
  headingLevel = 3,
}: PatternCardProps) {
  const Heading = headingLevel === 4 ? "h4" : "h3";
  const locale = useLocale();
  const secondaryName = patternSecondaryName(pattern, locale);
  return (
    <Link
      to={patternPath(pattern)}
      state={{ returnSearch }}
      className="group flex items-start gap-4 py-4 sm:gap-5"
    >
      <ThumbnailFrame load={pattern.loadThumbnail} />
      <div className="min-w-0 flex-1">
        <Heading className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-serif text-headword font-bold decoration-1 underline-offset-4 group-hover:underline">
            <Highlight text={patternHeadword(pattern, locale)} query={query} />
          </span>
          {secondaryName ? (
            <>
              {" "}
              <span className="text-meta text-graphite">
                <Highlight text={secondaryName} query={query} />
              </span>
            </>
          ) : null}
        </Heading>
        <p className="mt-1 text-body-sm text-graphite">
          <Highlight text={pattern.summary} query={query} />
        </p>
      </div>
    </Link>
  );
}
