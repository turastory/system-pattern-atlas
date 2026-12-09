import { COPY } from "@/entities/pattern/catalog/conways-law/copy";
import { DOMAINS, LAYERS, type Fn } from "@/entities/pattern/catalog/conways-law/recordedRuns";
import {
  DepLine,
  FnNode,
  TEAM_FILL,
  TeamBands,
} from "@/entities/pattern/catalog/conways-law/ConwayParts";
import {
  edgeKind,
  runOf,
  SCENES,
  type SceneId,
} from "@/entities/pattern/catalog/conways-law/simulation";
import { KIND_TONE, SCENE_GRID, shownCount } from "@/entities/pattern/catalog/conways-law/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;
const PANEL_X = 306;
const FNS: readonly Fn[] = DOMAINS.flatMap((d) => LAYERS.map((l) => `${d}/${l}` as Fn));

/** One chapter's scene, looping with no controls. */
export function ConwaysLawScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const setup = SCENES[scene];
  const run = runOf(scene);
  const grid = SCENE_GRID;
  const shown = shownCount(run.edges.length, share);
  const kinds = [...new Set(run.edges.map((dep) => edgeKind(scene, dep)))];
  const teamY = (team: string) => grid.y0 + setup.teams.indexOf(team) * grid.dy;
  const summary =
    scene === "reorg"
      ? copy.summary.reorg(run.mismatchFeatures, run.features)
      : copy.summary[scene];
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <TeamBands grid={grid} grouping={setup.grouping} />
      {DOMAINS.map((d, i) => (
        <Label key={d} x={grid.x0 + i * grid.dx} y={20} size={9.5} weight={600} tone="on">
          {d}
        </Label>
      ))}
      {run.edges.slice(0, shown).map((dep) => (
        <DepLine key={dep.join(">")} grid={grid} dep={dep} kind={edgeKind(scene, dep)} />
      ))}
      {FNS.map((fn) => (
        <FnNode key={fn} grid={grid} fn={fn} label={fn.split("/")[1]} size={9.5} />
      ))}
      <Label x={PANEL_X} y={20} size={9} weight={600} tone="on">
        {copy.teams}
      </Label>
      {setup.channels.map((c) => {
        const y1 = teamY(c.a);
        const y2 = teamY(c.b);
        if (c.chat)
          return (
            <g key="chat">
              <path
                d={`M${PANEL_X - 33} ${y1} Q${PANEL_X - 66} ${(y1 + y2) / 2} ${PANEL_X - 33} ${y2}`}
                fill="none"
                stroke={toneColor("probe")}
                strokeWidth={1.4}
                strokeDasharray="3 2"
              />
              <Label x={PANEL_X} y={Math.max(y1, y2) + 24} size={8.5} tone="probe">
                {copy.chat}
              </Label>
            </g>
          );
        return (
          <line
            key={`${c.a}-${c.b}`}
            x1={PANEL_X}
            y1={Math.min(y1, y2) + 11}
            x2={PANEL_X}
            y2={Math.max(y1, y2) - 11}
            stroke={INK}
            strokeWidth={1.2}
          />
        );
      })}
      {setup.teams.map((team, i) => (
        <g key={team}>
          <rect
            x={PANEL_X - 33}
            y={teamY(team) - 11}
            width={66}
            height={22}
            rx={11}
            fill={ROLE_FILL[TEAM_FILL[i] ?? "worker"]}
            stroke={INK}
            strokeWidth={1}
          />
          <Label x={PANEL_X} y={teamY(team)} size={9} tone="on">
            {team}
          </Label>
        </g>
      ))}
      {kinds.map((kind, i) => (
        <g key={kind}>
          <line
            x1={14 + i * 84}
            y1={196}
            x2={30 + i * 84}
            y2={196}
            stroke={kind === "internal" ? INK : toneColor(KIND_TONE[kind])}
            strokeWidth={kind === "internal" ? 1 : 1.8}
            strokeDasharray={kind === "mismatch" || kind === "violation" ? "4 3" : undefined}
          />
          <Label x={35 + i * 84} y={196} size={8.5} anchor="start" tone="on">
            {copy.kind[kind]}
          </Label>
        </g>
      ))}
      <Label x={14} y={216} size={9} anchor="start" mono tone="on">
        {copy.stats(run.published, run.detours, run.handoffsPerFeature)}
      </Label>
      {ended ? (
        <Label
          x={WIDTH - 10}
          y={236}
          size={10.5}
          weight={700}
          anchor="end"
          tone={scene === "reorg" || scene === "detour" ? "block" : "probe"}
        >
          {summary}
        </Label>
      ) : null}
    </Diagram>
  );
}
