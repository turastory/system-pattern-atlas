import { COPY } from "@/entities/pattern/catalog/tcp-handshake/copy";
import { Lifelines, SequenceMessages } from "@/entities/pattern/catalog/tcp-handshake/sequence";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/tcp-handshake/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const LAYOUT = { clientX: 52, serverX: 124, top: 14, pxPerMs: 0.84 } as const;

/**
 * The card loop: a client and a server lifeline, SYN and SYN-ACK in blue, then the ACK with the
 * request and the response in ink, at a 50 ms round trip.
 */
export function TcpHandshakeThumbnail() {
  const copy = COPY[useLocale()];
  const { run, slowdown, holdMs } = THUMBNAIL_SCENARIO;
  const playMs = run.endsAt * slowdown;
  const time = useLoopTime(playMs + holdMs, playMs);
  const now = Math.min(run.endsAt, time / slowdown);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lifelines layout={LAYOUT} untilMs={run.endsAt} />
          <SequenceMessages
            layout={LAYOUT}
            messages={run.messages}
            now={now}
            lineSize={8}
            weight={1.1}
            packetR={2.6}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
