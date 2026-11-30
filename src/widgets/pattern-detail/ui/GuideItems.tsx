import { useId, useState } from "react";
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

const marks = {
  do: {
    className: "text-positive",
    path: "M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1Z",
  },
  dont: {
    className: "text-negative",
    path: "M4 10a1 1 0 0 1 1-1h10a1 1 0 1 1 0 2H5a1 1 0 0 1-1-1Z",
  },
} as const;

/** When to use / when not to use: a plus or minus mark, then the item in two levels. */
export function GuidanceList({
  items,
  tone,
}: {
  readonly items: readonly string[];
  readonly tone: keyof typeof marks;
}) {
  return (
    <ul className="border-b border-rule">
      {items.map((item) => (
        <li key={item} className="flex gap-3 border-t border-rule py-3 text-body">
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            className={`mt-1.5 size-4 shrink-0 ${marks[tone].className}`}
          >
            <path d={marks[tone].path} />
          </svg>
          <LeadText text={item} className="min-w-0" />
        </li>
      ))}
    </ul>
  );
}

const CHEVRON_DOWN =
  "M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z";

function Tradeoff({ index, text }: { readonly index: number; readonly text: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { lead, rest } = splitLead(text);
  const number = (
    <span
      aria-hidden="true"
      className="font-serif text-body font-semibold text-subtle tabular-nums"
    >
      {index + 1}
    </span>
  );
  if (!rest) {
    return (
      <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] border-t border-rule py-3 text-body">
        {number}
        <span className="font-medium">{lead}</span>
      </li>
    );
  }
  return (
    <li className="border-t border-rule text-body">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="group grid min-h-12 w-full grid-cols-[1.75rem_minmax(0,1fr)_1.25rem] items-start gap-y-1 py-3 text-left"
      >
        {number}
        <span className="font-medium group-hover:underline group-hover:decoration-rule-strong group-hover:underline-offset-4">
          {lead}
        </span>
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          className="mt-1 size-4 text-subtle transition-transform group-hover:text-ink group-aria-expanded:rotate-180 motion-reduce:transition-none"
        >
          <path d={CHEVRON_DOWN} />
        </svg>
      </button>
      <div id={panelId} hidden={!open} className="pr-5 pb-4 pl-7 text-body-sm text-graphite">
        {rest}
      </div>
    </li>
  );
}

/** Trade-offs show their lead sentence; the detail opens on click. */
export function TradeoffList({ items }: { readonly items: readonly string[] }) {
  return (
    <ol className="border-b border-rule">
      {items.map((item, index) => (
        <Tradeoff key={item} index={index} text={item} />
      ))}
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
