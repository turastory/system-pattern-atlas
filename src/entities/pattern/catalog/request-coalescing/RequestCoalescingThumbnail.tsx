import { COPY } from "@/entities/pattern/catalog/request-coalescing/copy";
import {
  RC_RUNS,
  THUMBNAIL_SCENARIO,
  type RcRun,
} from "@/entities/pattern/catalog/request-coalescing/simulation";
import {
  answerColor,
  callColor,
  rowY,
  timeX,
} from "@/entities/pattern/catalog/request-coalescing/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const PANELS: readonly { readonly scene: RcRun; readonly x0: number }[] = [
  { scene: RC_RUNS.none, x0: 10 },
  { scene: RC_RUNS.coalesce, x0: 94 },
];
const PANEL_W = 72;
const END_MS = Math.max(...PANELS.map(({ scene }) => scene.endMs));

/**
 * The card loop: the none run (left) and the coalesce run (right). Requests on top, origin
 * calls below: 50 origin lines on the left, one on the right.
 */
export function RequestCoalescingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * END_MS;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {PANELS.map(({ scene, x0 }) => {
            const x = (at: number) => timeX(END_MS, at, x0, x0 + PANEL_W);
            return (
              <g key={scene.id}>
                {scene.requests.map((request, index) => {
                  if (request.sent > now) return null;
                  const waited = Math.min(request.latency, now - request.sent);
                  const y = rowY(index, scene.requests.length, 12, 58, 1);
                  return (
                    <line
                      key={index}
                      x1={x(request.sent)}
                      x2={Math.max(x(request.sent + waited), x(request.sent) + 1)}
                      y1={y}
                      y2={y}
                      stroke={waited >= request.latency ? answerColor(request.answer) : FAINT}
                      strokeWidth={0.9}
                    />
                  );
                })}
                <line x1={x0} x2={x0 + PANEL_W} y1={68} y2={68} stroke={WIRE} strokeWidth={0.8} />
                {scene.calls.map((call, index) => {
                  if (call.from > now) return null;
                  const y = rowY(index, scene.calls.length, 76, 100, 1);
                  return (
                    <line
                      key={index}
                      x1={x(call.from)}
                      x2={Math.max(x(Math.min(call.to, now)), x(call.from) + 1)}
                      y1={y}
                      y2={y}
                      stroke={callColor(call.isOk)}
                      strokeWidth={scene.calls.length === 1 ? 2.4 : 0.9}
                    />
                  );
                })}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
