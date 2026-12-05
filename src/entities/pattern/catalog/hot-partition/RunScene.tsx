import { COPY } from "@/entities/pattern/catalog/hot-partition/copy";
import { REDIS_RUN } from "@/entities/pattern/catalog/hot-partition/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 232;
const BASE = 168;
const MAX_H = 118;
const GROUP_X = [66, 176, 286] as const;
const BAR_W = 20;
const GROW_MS = 800;
const PLAY_MS = GROW_MS * 3;
const HOLD_MS = 3000;

/**
 * The recorded Redis Cluster run: for each scenario, the INCR calls each of the three masters
 * served in 15 s (bars), and the p50 latency of the writes the scenario is about. The bar of
 * the master holding the hot key is red when it falls behind.
 */
export function RunScene() {
  const copy = COPY[useLocale()].run;
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  const largest = Math.max(...REDIS_RUN.results.flatMap((result) => result.incrPerMaster));
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header(REDIS_RUN.version)}
      </Label>
      <path d={`M14 ${BASE + 0.5}H${WIDTH - 14}`} stroke={GRID} />
      {REDIS_RUN.results.map((result, group) => {
        const grown = Math.min(1, Math.max(0, (time - group * GROW_MS) / GROW_MS));
        const x = GROUP_X[group] ?? 0;
        const behind = result.p50Ms > 100;
        return (
          <g key={result.scenario}>
            {result.incrPerMaster.map((count, master) => {
              const h = (count / largest) * MAX_H * grown;
              const isHotMaster = master === 1 && behind;
              return (
                <rect
                  key={master}
                  x={x + (master - 1) * (BAR_W + 4) - BAR_W / 2}
                  y={BASE - h}
                  width={BAR_W}
                  height={h}
                  rx={2}
                  fill={isHotMaster ? STATE.fail.strong : INK}
                  opacity={isHotMaster ? 1 : 0.75}
                />
              );
            })}
            <Label x={x} y={BASE + 14} size={10} weight={700}>
              {copy.scenarios[result.scenario]}
            </Label>
            {grown >= 1 ? (
              <Label x={x} y={BASE + 29} size={9.5} mono tone={behind ? "fail" : "on"}>
                {copy.p50(result.p50Ms)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={10.5} weight={700} tone="fail">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
