import { COPY } from "@/entities/pattern/catalog/coordinated-omission/copy";
import { RUN } from "@/entities/pattern/catalog/coordinated-omission/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const BAR = { x: 8, w: 236, h: 10, maxMs: 1000 } as const;
const FIRST_Y = 70;
const ROW_GAP = 36;
const GROW_MS = 600;
const HOLD_MS = 3000;

const ROWS = [
  { key: "closed", p99Ms: RUN.closedRaw.p99Ms, count: RUN.closedRaw.count },
  { key: "open", p99Ms: RUN.openIntended.p99Ms, count: RUN.openIntended.count },
  { key: "k6Closed", p99Ms: RUN.k6Closed.p99Ms, count: RUN.k6Closed.count },
  { key: "k6Open", p99Ms: RUN.k6Open.p99Ms, count: RUN.k6Open.count },
] as const;

/**
 * The recorded runs: the p99 that four generators recorded for the same two 1 s pauses, as bars
 * on one scale, with how many latencies each recorded. Rows grow one after another; amber when
 * the pause shows in the p99.
 */
export function RunScene() {
  const locale = useLocale();
  const copy = COPY[locale].run;
  const play = GROW_MS * ROWS.length;
  const time = useLoopTime(play + HOLD_MS, play);
  const number = (value: number) => value.toLocaleString(locale === "ko" ? "ko-KR" : "en-US");
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      <Label x={8} y={30} anchor="start" size={9.5} mono tone="on">
        {copy.header}
      </Label>
      <Label x={BAR.x + BAR.w + 8} y={46} anchor="start" size={9}>
        {copy.p99}
      </Label>
      <Label x={WIDTH - 8} y={46} anchor="end" size={9}>
        {copy.count}
      </Label>
      {ROWS.map((item, index) => {
        const grown = Math.min(1, Math.max(0, (time - index * GROW_MS) / GROW_MS));
        const y = FIRST_Y + index * ROW_GAP;
        const isSlow = item.p99Ms > 50;
        return (
          <g key={item.key}>
            <Label x={BAR.x} y={y - 11} anchor="start" size={9.5} weight={700} tone="on">
              {copy.rows[item.key]}
            </Label>
            <rect x={BAR.x} y={y - BAR.h / 2 + 2} width={BAR.w} height={BAR.h} rx={2} fill={GRID} />
            <rect
              x={BAR.x}
              y={y - BAR.h / 2 + 2}
              width={Math.max(1.5, (BAR.w * Math.min(item.p99Ms, BAR.maxMs) * grown) / BAR.maxMs)}
              height={BAR.h}
              rx={2}
              fill={isSlow ? STATE.block.strong : INK}
            />
            {grown >= 1 ? (
              <>
                <Label
                  x={BAR.x + BAR.w + 8}
                  y={y + 2}
                  anchor="start"
                  size={9.5}
                  mono
                  weight={700}
                  tone={isSlow ? "block" : "on"}
                >
                  {`${item.p99Ms}ms`}
                </Label>
                <Label x={WIDTH - 8} y={y + 2} anchor="end" size={9.5} mono tone="on">
                  {number(item.count)}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="block">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
