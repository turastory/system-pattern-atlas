import type { Message, SequenceRun } from "@/entities/pattern/catalog/tcp-handshake/simulation";
import { firstByteMs, tlsFlights, type Connection } from "@/snippets/tls-handshake/handshake";

/*
 * Fixed message timelines for the TLS handshake scenes and thumbnail, built from the flights of
 * the page's TypeScript example (snippets/tls-handshake/handshake.ts) on top of a TCP
 * handshake. A message crosses the network in half a round trip.
 */

export const RTT_MS = 50;

export const CONNECTIONS = {
  full12: { tls: "1.2", resumed: false, earlyData: false },
  full13: { tls: "1.3", resumed: false, earlyData: false },
  resumed12: { tls: "1.2", resumed: true, earlyData: false },
  resumed13: { tls: "1.3", resumed: true, earlyData: false },
  early13: { tls: "1.3", resumed: true, earlyData: true },
} as const satisfies Record<string, Connection>;

export type ConnectionId = keyof typeof CONNECTIONS;

/**
 * One request on a new connection: SYN and SYN-ACK in grey, the TLS flights in blue, then the
 * request and its response. The client's last Finished rides with the request when the
 * protocol lets it (TLS 1.3, resumed TLS 1.2). With early data the request is in the first
 * flight and the response follows the server's flight. `replay` sends the same first flight
 * once more on a second connection, as an attacker who copied it would.
 */
export function connectionRun(
  connection: Connection,
  rttMs = RTT_MS,
  options: { readonly replay?: boolean; readonly prefix?: string } = {},
  startMs = 0,
): SequenceRun {
  const half = rttMs / 2;
  const id = (name: string) => `${options.prefix ?? ""}${name}`;
  const messages: Message[] = [
    {
      id: id("syn"),
      from: "client",
      sendAt: startMs,
      arriveAt: startMs + half,
      lines: ["SYN"],
      kind: "handshake",
      tone: "idle",
    },
    {
      id: id("synack"),
      from: "server",
      sendAt: startMs + half,
      arriveAt: startMs + rttMs,
      lines: ["SYN-ACK"],
      kind: "handshake",
      tone: "idle",
    },
  ];
  const flights = tlsFlights(connection);
  let at = startMs + rttMs;
  flights.forEach((flight, index) => {
    const lines = [...flight.messages];
    if (connection.earlyData && flight.from === "server") lines.push("200 OK");
    messages.push({
      id: id(`flight${index}`),
      from: flight.from,
      sendAt: at,
      arriveAt: at + half,
      lines,
      kind: "handshake",
      ...(connection.earlyData && index === 0 ? { tone: "block" as const } : {}),
    });
    at += half;
  });
  if (!connection.earlyData) {
    const trailing =
      flights.at(-1)?.from === "server" && connection.tls === "1.3" ? ["Finished"] : [];
    const resumedTrailing =
      connection.tls === "1.2" && connection.resumed ? ["ChangeCipherSpec", "Finished"] : [];
    messages.push({
      id: id("get"),
      from: "client",
      sendAt: at,
      arriveAt: at + half,
      lines: [...trailing, ...resumedTrailing, "GET /"],
      kind: "data",
    });
    messages.push({
      id: id("ok"),
      from: "server",
      sendAt: at + half,
      arriveAt: at + rttMs,
      lines: ["200 OK"],
      kind: "data",
    });
    at += rttMs;
  }
  return { rttMs, messages, endsAt: at };
}

/** The 0-RTT scene: early data on a resumed session, then the same first flight replayed. */
export function replayRun(rttMs = RTT_MS): SequenceRun {
  const first = connectionRun(CONNECTIONS.early13, rttMs);
  const gap = rttMs / 2;
  const second = connectionRun(
    CONNECTIONS.early13,
    rttMs,
    { prefix: "replay-" },
    first.endsAt + gap,
  );
  const replayed = second.messages.map((item) =>
    item.id === "replay-flight0"
      ? { ...item, lines: ["ClientHello", "early data"], tone: "fail" as const }
      : item,
  );
  return { rttMs, messages: [...first.messages, ...replayed], endsAt: second.endsAt };
}

/** When the response of the first request arrives, from the model in handshake.ts. */
export function responseAt(connection: Connection, rttMs = RTT_MS): number {
  return firstByteMs(rttMs, connection);
}

/** The thumbnail replays a TLS 1.3 connection. */
export const THUMBNAIL_SCENARIO = {
  run: connectionRun(CONNECTIONS.full13),
  slowdown: 20,
  holdMs: 1600,
} as const;
