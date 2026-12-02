import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/graceful-degradation/copy";
import { PARTS, type Part } from "@/entities/pattern/catalog/graceful-degradation/simulation";
import {
  failedPart,
  faultTone,
  loadingShare,
  pageBlocks,
  recentAnswerMs,
  statusTone,
} from "@/entities/pattern/catalog/graceful-degradation/stage";
import {
  faultAt,
  SceneReplay,
  type DegradationScene,
} from "@/entities/pattern/catalog/graceful-degradation/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { PageFrame } from "@/shared/sim/page";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const FRAME = { x: 12, y: 40, w: 162, h: 150 } as const;
const DEP = { x: 290, w: 104, h: 30 } as const;
const DEP_Y: Record<Part, number> = { product: 58, reviews: 124, recommendations: 190 };
/** The loading bar fills over the 2 s timeout. */
const LOADING_SCALE_MS = 2000;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the graceful degradation model, looping like a card thumbnail with no
 * controls: the last page answered on the left (live parts in ink, fallbacks in amber with a
 * tag, an error mark when it failed) and its three dependencies on the right, each with its
 * timeout and the calls it has open. The caption names the fault; the page counts appear once
 * the run ends.
 */
export function GracefulDegradationScene({ scene }: { readonly scene: DegradationScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [replay] = useState(() => new SceneReplay(scene));
  replay.at(time);
  const { sim } = replay;
  const ended = time >= scene.runMs;
  const fault = faultAt(scene, sim.now);
  const page = replay.lastPage;
  const failed = failedPart(page);
  const answer = recentAnswerMs(sim);
  const copyAge = replay.reviewsCopyAt === null ? null : sim.now - replay.reviewsCopyAt;
  const open = sim.openCalls;
  const killed = (part: Part) => replay.killed && sim.params.killSwitch.includes(part);
  const pageTone: Tone = page ? statusTone(page.status) : "on";

  const caption = replay.killed
    ? copy.story.killOn
    : sim.now >= scene.faultFromMs
      ? copy.story.fault(scene.faultPart, scene.fault)
      : copy.story.allHealthy;
  const { full, degraded, failed: failedPages } = sim.pages;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {PARTS.map((part) => {
        const y = DEP_Y[part];
        const lane: Point[] = [
          [FRAME.x + FRAME.w + 3, y],
          [DEP.x - DEP.w / 2 - 3, y],
        ];
        const tone = killed(part) ? "idle" : (faultTone(fault[part] ?? "ok") ?? "on");
        return (
          <Lane
            key={`lane-${part}`}
            points={lane}
            tone={tone === "on" && open[part] === 0 ? "idle" : tone}
            weight={1.2}
            dashed={killed(part)}
          />
        );
      })}

      <Label x={FRAME.x} y={FRAME.y - 14} anchor="start" size={11} tone="on" weight={600}>
        {copy.story.page}
      </Label>
      <Label x={FRAME.x + FRAME.w} y={FRAME.y - 14} anchor="end" size={11} mono tone={pageTone}>
        {`${copy.answer} ${copy.ms(answer)}`}
      </Label>
      <PageFrame
        x={FRAME.x}
        y={FRAME.y}
        w={FRAME.w}
        h={FRAME.h}
        blocks={pageBlocks(page, copy.blocks, copyAge)}
        loading={loadingShare(sim, LOADING_SCALE_MS)}
        tagSize={10}
        {...(failed ? { error: copy.failed(failed) } : {})}
      />

      {PARTS.map((part) => {
        const y = DEP_Y[part];
        const config = sim.configFor(part);
        const tone = faultTone(fault[part] ?? "ok");
        return (
          <g key={part}>
            <Label x={DEP.x} y={y - DEP.h / 2 - 9} size={10} mono>
              {copy.story.spec(config.criticality === "essential", config.timeoutMs)}
            </Label>
            <Node
              x={DEP.x}
              y={y}
              w={DEP.w}
              h={DEP.h}
              radius={6}
              role="service"
              label={part}
              fontSize={10.5}
              {...(tone ? { tone } : {})}
            />
            <Label
              x={DEP.x}
              y={y + DEP.h / 2 + 10}
              size={10}
              tone={killed(part) ? "block" : "idle"}
            >
              {killed(part) ? copy.killed : copy.openCalls(open[part])}
            </Label>
          </g>
        );
      })}

      {ended ? (
        <Label x={FRAME.x} y={HEIGHT - 14} anchor="start" size={12} weight={700} tone="on">
          {copy.story.outcome(full, degraded, failedPages)}
        </Label>
      ) : (
        <Label x={FRAME.x} y={HEIGHT - 14} anchor="start" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
