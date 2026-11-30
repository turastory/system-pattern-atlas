import { COPY } from "@/entities/pattern/catalog/write-skew/copy";
import {
  findRun,
  STEP_COUNT,
  stepView,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
} from "@/entities/pattern/catalog/write-skew/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = findRun(VERIFIED, THUMBNAIL_KEY);

/**
 * The card loop: the recorded PostgreSQL REPEATABLE READ run of the on-call doctors. Both read
 * two on call, both go off call, both commit, and nobody is left on call.
 */
export function WriteSkewThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const cursor = thumbnailCursor(time);
  const done = cursor >= STEP_COUNT && RUN.final !== null;

  const label = (index: number): string => {
    const step = RUN.steps[index];
    if (!step) return "";
    if (step.action === "begin") return "BEGIN";
    if (step.action === "commit") return "COMMIT";
    if (step.action === "write") return `UPDATE ${step.session === "T1" ? "Alice" : "Bob"}`;
    return stepView(step, index, cursor).kind === "pending"
      ? "SELECT"
      : `SELECT: ${copy.thumb.rows(step.rows ?? 0)}`;
  };

  return (
    <ThumbStage>
      <div className="grid grid-cols-2 gap-x-2 px-2 pt-1.5 font-mono text-[7px] leading-[9px]">
        {(["T1", "T2"] as const).map((session) => (
          <div key={session} className="grid content-start gap-[1px]">
            <span className="font-sans text-[8px] font-semibold text-slate-700">{session}</span>
            {RUN.steps.map((step, index) => {
              if (step.session !== session) return null;
              const issued = index < cursor;
              return (
                <span
                  key={index}
                  className={`truncate rounded-sm px-0.5 ${
                    !issued
                      ? "text-slate-300"
                      : index === cursor - 1
                        ? "bg-amber-100 text-slate-900"
                        : step.action === "commit"
                          ? "text-emerald-700"
                          : "text-slate-800"
                  }`}
                >
                  {label(index)}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div
        className={`absolute inset-x-2 bottom-2 rounded border px-1.5 py-1 text-[8px] font-semibold ${
          done
            ? "border-rose-300 bg-rose-50 text-rose-800"
            : "border-slate-200 bg-slate-50 text-slate-500"
        }`}
      >
        {done && RUN.final
          ? `${copy.thumb.onCall(RUN.final.count)}, ${copy.thumb.broken}`
          : "PostgreSQL REPEATABLE READ"}
      </div>
    </ThumbStage>
  );
}
