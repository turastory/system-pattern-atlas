import { COPY } from "@/entities/pattern/catalog/l4-l7-load-balancer/copy";
import { RECORDED } from "@/entities/pattern/catalog/l4-l7-load-balancer/recordedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const ROWS = [
  { key: "l4", scenario: "ip-l4", y: 58 },
  { key: "pp", scenario: "ip-l4-proxy-protocol", y: 118 },
  { key: "l7", scenario: "ip-l7", y: 178 },
] as const;
const X = { client: 78, lb: 148, backend: 214 } as const;
const LEG_MS = 600;
const STAGGER_MS = 450;
const PLAY_MS = STAGGER_MS * (ROWS.length - 1) + 2 * LEG_MS;
const HOLD_MS = 2600;

/**
 * The recorded address runs: for an L4 listener, the same with a PROXY protocol header, and an
 * L7 listener, a request travels client to Envoy to backend, and the backend shows the peer
 * address it saw and what X-Forwarded-For carried.
 */
export function AddressScene() {
  const copy = COPY[useLocale()].address;
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  const who = (value: "lb" | "client" | "none") =>
    value === "lb" ? copy.lb : value === "client" ? copy.client : copy.none;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {ROWS.map((row, index) => {
        const recorded = RECORDED.rows[row.scenario];
        const elapsed = time - index * STAGGER_MS;
        const first: Point[] = [
          [X.client + 20, row.y],
          [X.lb - 22, row.y],
        ];
        const second: Point[] = [
          [X.lb + 22, row.y],
          [X.backend - 16, row.y],
        ];
        const arrived = elapsed >= 2 * LEG_MS;
        return (
          <g key={row.key}>
            <Label x={10} y={row.y - 22} anchor="start" size={10} weight={700} mono>
              {copy.rows[row.key]}
            </Label>
            <Lane points={first} tone="on" weight={1.2} arrow={false} />
            <Lane points={second} tone="on" weight={1.2} arrow={false} />
            <Node
              x={X.client}
              y={row.y}
              w={38}
              h={24}
              radius={6}
              role="client"
              glyph="client"
              glyphScale={0.55}
            />
            <Node
              x={X.lb}
              y={row.y}
              w={42}
              h={24}
              radius={6}
              role="gate"
              label="Envoy"
              fontSize={9}
            />
            <Node
              x={X.backend}
              y={row.y}
              w={30}
              h={24}
              radius={6}
              role="service"
              label="b"
              fontSize={10}
            />
            {elapsed >= 0 && elapsed < LEG_MS ? (
              <Packet points={first} t={elapsed / LEG_MS} r={4} />
            ) : null}
            {elapsed >= LEG_MS && elapsed < 2 * LEG_MS ? (
              <Packet
                points={second}
                t={(elapsed - LEG_MS) / LEG_MS}
                r={4}
                tone={row.key === "pp" ? "probe" : "on"}
              />
            ) : null}
            {arrived ? (
              <>
                <Label
                  x={X.backend + 22}
                  y={row.y - 4}
                  anchor="start"
                  size={9.5}
                  mono
                  tone={recorded.peer === "client" ? "probe" : "on"}
                >
                  {`${copy.peer} ${who(recorded.peer)}`}
                </Label>
                <Label
                  x={X.backend + 22}
                  y={row.y + 10}
                  anchor="start"
                  size={9.5}
                  mono
                  tone={recorded.xff === "client" ? "probe" : "on"}
                >
                  {`XFF ${who(recorded.xff)}`}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 10} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
