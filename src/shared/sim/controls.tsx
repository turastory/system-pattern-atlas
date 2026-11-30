import { useId, type ReactNode } from "react";

/*
 * Controls for the simulation stage. Like the demos, they use the default Tailwind palette and
 * stay light in both site themes (the stage is the light `canvas`).
 */

export interface PlaybackCopy {
  readonly play: string;
  readonly pause: string;
  readonly step: string;
  readonly speed: string;
}

export function PlaybackBar({
  running,
  onRunningChange,
  onStep,
  speed,
  onSpeedChange,
  copy,
  children,
}: {
  readonly running: boolean;
  readonly onRunningChange: (running: boolean) => void;
  readonly onStep?: () => void;
  readonly speed: number;
  readonly onSpeedChange: (speed: number) => void;
  readonly copy: PlaybackCopy;
  /** Extra status shown at the end of the bar, e.g. the simulated clock. */
  readonly children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
      <button
        type="button"
        onClick={() => onRunningChange(!running)}
        className="min-h-8 rounded-md bg-slate-900 px-3 font-medium text-white hover:bg-slate-700"
      >
        {running ? copy.pause : copy.play}
      </button>
      {onStep ? (
        <button
          type="button"
          onClick={onStep}
          disabled={running}
          className="min-h-8 rounded-md border border-slate-300 bg-white px-3 hover:bg-slate-50 disabled:opacity-40"
        >
          {copy.step}
        </button>
      ) : null}
      <Segmented
        label={copy.speed}
        value={String(speed)}
        options={[
          { value: "0.5", label: "0.5×" },
          { value: "1", label: "1×" },
          { value: "2", label: "2×" },
          { value: "4", label: "4×" },
        ]}
        onChange={(value) => onSpeedChange(Number(value))}
      />
      {children ? <span className="ml-auto tabular-nums text-slate-500">{children}</span> : null}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  format = String,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly format?: (value: number) => string;
  readonly onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1 text-xs text-slate-700">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="font-medium tabular-nums text-slate-900">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-slate-900"
      />
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md bg-slate-200 p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className="min-h-7 rounded px-2 text-xs text-slate-700 aria-checked:bg-white aria-checked:font-medium aria-checked:text-slate-900 aria-checked:shadow-sm"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-xs text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-slate-900"
      />
      {label}
    </label>
  );
}

/** A labelled number for the stage, e.g. "Calls rejected 12". */
export function Stat({
  label,
  value,
  tone = "neutral",
}: {
  readonly label: string;
  readonly value: ReactNode;
  readonly tone?: "neutral" | "good" | "bad" | "muted";
}) {
  const color = {
    neutral: "text-slate-900",
    good: "text-emerald-700",
    bad: "text-rose-700",
    muted: "text-slate-500",
  }[tone];
  return (
    <div className="grid gap-0.5">
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className={`text-base font-semibold tabular-nums ${color}`}>{value}</span>
    </div>
  );
}
