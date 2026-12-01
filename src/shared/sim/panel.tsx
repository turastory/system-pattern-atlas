import { useId, type CSSProperties, type ReactNode } from "react";

import { useLocale, type Locale } from "@/shared/i18n/locale";

/*
 * Controls under the diagram (see README.md). Controls are grouped in labelled columns by the
 * part of the system they change ("Breaker settings", "Service"). Each control shows a short
 * label, the real config name in mono and the value in mono; helper sentences go in an InfoTip,
 * never on the stage.
 */

const PANEL_COPY: Record<Locale, { readonly restarts: string }> = {
  ko: { restarts: "바꾸면 처음부터 다시 시작합니다" },
  en: { restarts: "Changing these restarts the run" },
};

/** Columns that wrap to one column on narrow stages. */
export function ControlColumns({
  children,
  template = "repeat(auto-fit, minmax(14rem, 1fr))",
}: {
  readonly children: ReactNode;
  /** CSS grid-template-columns from the `sm` breakpoint up. */
  readonly template?: string;
}) {
  return (
    <div
      className="grid grid-cols-1 gap-x-10 gap-y-6 sm:[grid-template-columns:var(--cols)]"
      style={{ "--cols": template } as CSSProperties}
    >
      {children}
    </div>
  );
}

/**
 * One group of controls under a title. `restarts` adds an icon whose tooltip says that changing
 * these settings restarts the run; `tip` adds an info icon with any other helper text.
 */
export function ControlColumn({
  title,
  restarts = false,
  tip,
  children,
  className,
}: {
  readonly title: ReactNode;
  readonly restarts?: boolean;
  readonly tip?: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  const copy = PANEL_COPY[useLocale()];
  return (
    <section className={`grid min-w-0 content-start gap-2.5 ${className ?? ""}`}>
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
        {title}
        {restarts ? (
          <InfoTip text={copy.restarts}>
            <RestartIcon className="size-3" />
          </InfoTip>
        ) : null}
        {tip ? <InfoTip text={tip} /> : null}
      </h3>
      {children}
    </section>
  );
}

/**
 * A label line: name, config key in mono, value in mono at the right. In a narrow column the
 * config key truncates first and the name after it; both keep their full text in `title`.
 */
function ControlHead({
  htmlFor,
  label,
  param,
  value,
  tip,
}: {
  readonly htmlFor?: string;
  readonly label: ReactNode;
  readonly param?: string;
  readonly value?: ReactNode;
  readonly tip?: string;
}) {
  const Name = htmlFor ? "label" : "span";
  return (
    <span className="flex min-w-0 items-baseline gap-2 text-[13px] leading-tight">
      <Name
        htmlFor={htmlFor}
        title={typeof label === "string" ? label : undefined}
        className="min-w-0 truncate font-medium text-slate-900"
      >
        {label}
      </Name>
      {param ? (
        <span
          title={param}
          className="min-w-0 shrink-[1000] truncate font-mono text-[11px] text-slate-400"
          translate="no"
        >
          {param}
        </span>
      ) : null}
      {tip ? <InfoTip text={tip} /> : null}
      {value !== undefined ? (
        <output
          htmlFor={htmlFor}
          className="ml-auto shrink-0 font-mono text-[13px] font-semibold whitespace-nowrap text-slate-900 tabular-nums"
        >
          {value}
        </output>
      ) : null}
    </span>
  );
}

/** A thin slider with its label line. */
export function RangeControl({
  label,
  param,
  value,
  min,
  max,
  step = 1,
  format = String,
  tip,
  onChange,
}: {
  readonly label: ReactNode;
  /** The real config name, e.g. `failureRateThreshold`. */
  readonly param?: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly format?: (value: number) => string;
  readonly tip?: string;
  readonly onChange: (value: number) => void;
}) {
  const id = useId();
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="grid min-w-0 gap-1">
      <ControlHead htmlFor={id} label={label} param={param} value={format(value)} tip={tip} />
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ "--fill": `${fill}%` } as CSSProperties}
        className="h-[18px] w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 [&::-moz-range-progress]:h-0.5 [&::-moz-range-progress]:bg-slate-900 [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-2.5 [&::-moz-range-thumb]:rounded-[2px] [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-slate-900 [&::-moz-range-track]:h-0.5 [&::-moz-range-track]:bg-slate-300 [&::-webkit-slider-runnable-track]:h-0.5 [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,#0f172a_var(--fill),#cbd5e1_var(--fill))] [&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-[2px] [&::-webkit-slider-thumb]:bg-slate-900"
      />
    </div>
  );
}

/** Segmented buttons for a few discrete values. */
export function ChoiceControl<T extends string | number>({
  label,
  param,
  value,
  options,
  tip,
  onChange,
}: {
  readonly label: ReactNode;
  readonly param?: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: ReactNode }[];
  readonly tip?: string;
  readonly onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1.5">
      <span id={id} className="block min-w-0">
        <ControlHead label={label} param={param} tip={tip} />
      </span>
      <Segmented labelledBy={id} value={value} options={options} onChange={onChange} />
    </div>
  );
}

/** The segmented group itself, also used by the transport row. */
export function Segmented<T extends string | number>({
  label,
  labelledBy,
  value,
  options,
  onChange,
  mono = false,
}: {
  readonly label?: string;
  readonly labelledBy?: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: ReactNode }[];
  readonly onChange: (value: T) => void;
  readonly mono?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      className="inline-flex flex-wrap gap-0.5 justify-self-start"
    >
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-7 max-w-full min-w-8 rounded px-2 py-1 text-[12px] leading-tight text-slate-500 hover:text-slate-900 aria-checked:bg-white aria-checked:text-slate-900 aria-checked:shadow-[inset_0_0_0_1px_#d4d7dc] ${mono ? "font-mono" : ""}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A switch for a live on/off setting, with the config keys it stands for under it. */
export function SwitchControl({
  label,
  spec,
  checked,
  tip,
  onChange,
}: {
  readonly label: ReactNode;
  /** Config keys and values in mono, e.g. `maxTokens 10  tokenRatio 0.1`. */
  readonly spec?: string;
  readonly checked: boolean;
  readonly tip?: string;
  readonly onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="flex items-center gap-2 text-[13px] text-slate-900">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="relative h-3.5 w-[26px] shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-2.5 after:rounded-full after:bg-white after:transition-[left] checked:bg-slate-900 checked:after:left-[14px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        />
        <label htmlFor={id} className="cursor-pointer font-medium">
          {label}
        </label>
        {tip ? <InfoTip text={tip} /> : null}
      </span>
      {spec ? (
        <span className="pl-[34px] font-mono text-[11px] text-slate-400" translate="no">
          {spec}
        </span>
      ) : null}
    </div>
  );
}

/** A small action, e.g. "Start outage". `tone="fail"` for the one that breaks things. */
export function ActionButton({
  children,
  onClick,
  disabled,
  tone = "plain",
}: {
  readonly children: ReactNode;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  readonly tone?: "plain" | "fail";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`h-[26px] rounded-[5px] border border-slate-300 bg-white px-2.5 text-[12px] disabled:cursor-default disabled:opacity-40 ${tone === "fail" ? "text-red-700 hover:border-red-500" : "text-slate-900 hover:border-slate-900"}`}
    >
      {children}
    </button>
  );
}

/**
 * Helper text behind an icon: shown on hover and keyboard focus, read by screen readers as the
 * icon's name. Defaults to an "i" icon.
 */
export function InfoTip({
  text,
  children,
}: {
  readonly text: string;
  readonly children?: ReactNode;
}) {
  return (
    <span
      tabIndex={0}
      role="img"
      aria-label={text}
      className="group relative inline-flex cursor-help items-center text-slate-400 outline-none hover:text-slate-700 focus-visible:text-slate-900"
    >
      {children ?? (
        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
          <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M8 7v4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="8" cy="4.9" r="0.9" fill="currentColor" />
        </svg>
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden w-max max-w-64 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-1 text-[12px] leading-snug font-normal whitespace-normal text-white group-hover:block group-focus-visible:block"
      >
        {text}
      </span>
    </span>
  );
}

export function RestartIcon({ className }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 10a6 6 0 1 0 2-4.5" />
      <path d="M4 3v3.5h3.5" />
    </svg>
  );
}
