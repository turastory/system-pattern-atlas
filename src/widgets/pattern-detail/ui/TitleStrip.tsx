import type { ReactNode, Ref } from "react";
import { Link, useLocation } from "react-router";

import {
  patternHeadword,
  patternSecondaryName,
  type Pattern,
} from "@/entities/pattern/model/pattern";
import { CopyPageButton } from "@/features/copy-page/ui/CopyPageButton";
import { useLocale } from "@/shared/i18n/locale";
import { useMessages } from "@/shared/i18n/messages";
import { navLinkClassName } from "@/shared/ui/primitives/textLink";

export interface TitleStripLink {
  readonly id: string;
  readonly label: string;
}

/**
 * One slim band above the stage: breadcrumb, headword with its English term, the one-line
 * summary, and on wide screens jump links and copy page at the right.
 */
export function TitleStrip({
  pattern,
  breadcrumb,
  links,
  headingRef,
}: {
  readonly pattern: Pattern;
  readonly breadcrumb?: ReactNode;
  readonly links: readonly TitleStripLink[];
  readonly headingRef: Ref<HTMLHeadingElement>;
}) {
  const locale = useLocale();
  const messages = useMessages();
  const { pathname, search } = useLocation();
  const secondaryName = patternSecondaryName(pattern, locale);
  return (
    <div className="mx-auto max-w-wide px-4 pt-5 pb-4 sm:px-6">
      {breadcrumb}
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
          >
            <span className="font-serif text-display-sm font-bold sm:text-display">
              {patternHeadword(pattern, locale)}
            </span>
            {secondaryName ? (
              <>
                {" "}
                <span className="text-lead text-graphite">{secondaryName}</span>
              </>
            ) : null}
          </h1>
          <p className="basis-full text-lead text-graphite lg:basis-auto lg:border-l lg:border-rule-strong lg:pl-4">
            {pattern.summary}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <nav aria-label={messages.detail.jump} className="mr-2 hidden items-center gap-1 lg:flex">
            {links.map(({ id, label }) => (
              <Link
                key={id}
                to={{ pathname, search, hash: `#${id}` }}
                className={`inline-flex min-h-9 items-center rounded-control px-2 text-caption hover:bg-field ${navLinkClassName}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <CopyPageButton pattern={pattern} />
        </div>
      </div>
    </div>
  );
}
