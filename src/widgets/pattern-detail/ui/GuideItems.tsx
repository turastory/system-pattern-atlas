import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import {
  patternPath,
  type PatternAlternative,
  type PatternCase,
} from "@/entities/pattern/model/pattern";
import { useMessages } from "@/shared/i18n/messages";
import { textLinkClassName } from "@/shared/ui/primitives/textLink";
import { splitLead } from "@/widgets/pattern-detail/lib/splitLead";

/**
 * A guidance item in two levels (D-023): the first sentence in ink at body size, the detail
 * after it smaller and in graphite.
 */
export function LeadText({
  text,
  className = "",
}: {
  readonly text: string;
  readonly className?: string;
}) {
  const { lead, rest } = splitLead(text);
  return (
    <p className={className}>
      <span className="text-ink">{lead}</span>
      {rest ? <span className="mt-0.5 block text-body-sm text-graphite">{rest}</span> : null}
    </p>
  );
}

/**
 * When to use / when not to use as a bullet list: the lead in note form (its closing dot
 * dropped), the detail as a sentence under it.
 */
export function GuidanceList({ items }: { readonly items: readonly string[] }) {
  return (
    <ul className="list-disc space-y-4 pl-5 text-body text-ink marker:text-subtle">
      {items.map((item) => {
        const { lead, rest } = splitLead(item);
        return (
          <li key={item}>
            <p className="font-semibold">{lead.replace(/\.$/, "")}</p>
            {rest ? <p className="mt-0.5">{rest}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Trade-offs as a numbered list: the lead sentence in bold, the detail under it, all open. */
export function TradeoffList({ items }: { readonly items: readonly string[] }) {
  return (
    <ol className="space-y-6">
      {items.map((item, index) => {
        const { lead, rest } = splitLead(item);
        return (
          <li key={item} className="grid grid-cols-[1.75rem_minmax(0,1fr)] text-body">
            <span aria-hidden="true" className="font-serif font-semibold text-subtle tabular-nums">
              {index + 1}
            </span>
            <div>
              <p className="font-semibold text-ink">{lead}</p>
              {rest ? <p className="mt-1 text-ink">{rest}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const ICON_EXTERNAL = "M7 4h9v9h-2V7.4l-7.3 7.3-1.4-1.4L12.6 6H7V4Z";

/** Real cases as a ledger: the name on the left, the scenario and its source on the right. */
export function CaseList({ cases }: { readonly cases: readonly PatternCase[] }) {
  return (
    <ul className="border-b border-rule">
      {cases.map((item) => (
        <li
          key={item.sourceUrl}
          className="grid gap-1 border-t border-rule py-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-8"
        >
          <p className="font-serif text-lead font-semibold">{item.title}</p>
          <div className="min-w-0 text-body">
            <LeadText text={item.scenario} />
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className={`mt-2 inline-flex items-center gap-1 text-meta ${textLinkClassName}`}
            >
              {item.sourceLabel}
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
                className="size-3 shrink-0 text-subtle"
              >
                <path d={ICON_EXTERNAL} />
              </svg>
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Alternatives: the name (linked once it is written) and why to pick it, in two levels. */
export function AlternativeList({
  alternatives,
}: {
  readonly alternatives: readonly PatternAlternative[];
}) {
  const messages = useMessages();
  return (
    <dl className="border-b border-rule">
      {alternatives.map((alternative) => {
        const target = alternative.slug ? findPatternBySlug(alternative.slug) : undefined;
        return (
          <div
            key={alternative.name}
            className="grid gap-1 border-t border-rule py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-8"
          >
            <dt className="font-semibold">
              {target ? (
                <Link to={patternPath(target)} className={textLinkClassName}>
                  {alternative.name}
                </Link>
              ) : (
                <>
                  {alternative.name}{" "}
                  <span className="text-meta font-normal text-subtle">
                    {messages.detail.planned}
                  </span>
                </>
              )}
            </dt>
            <dd className="min-w-0 text-body">
              <LeadText text={alternative.reason} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
