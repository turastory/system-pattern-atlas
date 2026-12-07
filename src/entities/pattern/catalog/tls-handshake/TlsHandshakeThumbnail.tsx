import { Lifelines, SequenceMessages } from "@/entities/pattern/catalog/tcp-handshake/sequence";
import { COPY } from "@/entities/pattern/catalog/tls-handshake/copy";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/tls-handshake/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const LAYOUT = { clientX: 30, serverX: 146, top: 12, pxPerMs: 0.58 } as const;

/**
 * The card loop: a TLS 1.3 connection. TCP's SYN and SYN-ACK in grey, ClientHello and the
 * server's flight in blue, then the request with Finished and the response in ink.
 */
export function TlsHandshakeThumbnail() {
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
            weight={1.2}
            packetR={2.6}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
