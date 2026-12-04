import { COPY } from "@/entities/pattern/catalog/hybrid-logical-clock/copy";
import {
  CRDB_RUN,
  recordedStep,
  shortHlc,
} from "@/entities/pattern/catalog/hybrid-logical-clock/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const ROW_Y0 = 40;
const ROW_GAP = 24;
const STEP_MS = 750;
const HOLD_MS = 2_600;

interface Row {
  readonly session: "s1" | "s2";
  readonly statement: string;
  readonly value: string;
  readonly tone: Tone;
}

/** The recorded run, one row per statement group, in the order the two sessions ran them. */
export const ROWS: readonly Row[] = [
  { session: "s2", statement: "BEGIN; SELECT … FROM audit", value: "", tone: "on" },
  {
    session: "s1",
    statement: "SELECT owner … id = 'a'",
    value: recordedStep("6").value,
    tone: "on",
  },
  {
    session: "s1",
    statement: "cluster_logical_timestamp()",
    value: shortHlc(CRDB_RUN.t1),
    tone: "on",
  },
  { session: "s2", statement: "UPSERT ('a', 'late'); COMMIT", value: "ok", tone: "on" },
  {
    session: "s1",
    statement: "crdb_internal_mvcc_timestamp",
    value: shortHlc(recordedStep("11").value.split(" ")[1]!),
    tone: "probe",
  },
  {
    session: "s1",
    statement: `AS OF ${shortHlc(CRDB_RUN.t1)}`,
    value: recordedStep("12").value,
    tone: "on",
  },
  {
    session: "s1",
    statement: `AS OF ${shortHlc(CRDB_RUN.t2)}`,
    value: recordedStep("13").value,
    tone: "probe",
  },
];

/**
 * The recorded CockroachDB run as a list that fills one row at a time: s2 starts first, s1 reads
 * row a and gets its HLC timestamp, s2's write lands one logical tick above that read, and
 * AS OF SYSTEM TIME at each of the two timestamps returns the old and the new value.
 */
export function CrdbRunScene() {
  const copy = COPY[useLocale()];
  const playMs = ROWS.length * STEP_MS;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const shown = Math.min(ROWS.length, Math.floor(time / STEP_MS) + 1);
  const ended = time >= playMs;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.crdb.title}>
      <Label x={8} y={14} anchor="start" size={10.5} mono>
        {copy.crdb.header(CRDB_RUN.version)}
      </Label>
      {ROWS.slice(0, shown).map((row, index) => {
        const y = ROW_Y0 + index * ROW_GAP;
        return (
          <g key={index}>
            <TxLane x={8} y={y} w={26} label={row.session} chipWidth={26} fontSize={9.5} />
            <Label x={42} y={y} anchor="start" size={9.5} mono>
              {row.statement}
            </Label>
            <Label x={WIDTH - 8} y={y} anchor="end" size={10} weight={700} mono tone={row.tone}>
              {row.value}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={210} anchor="end" size={11} weight={700} tone="on">
          {copy.crdb.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
