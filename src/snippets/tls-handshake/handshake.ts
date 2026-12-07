/**
 * Round trips before an HTTPS request can be sent on a new TCP connection.
 *
 * - TCP: one round trip (SYN, SYN-ACK; RFC 9293).
 * - TLS 1.2 full handshake: two more (RFC 5246, Figure 1). Resuming a session (session ID or
 *   ticket): one (RFC 5246, Figure 2).
 * - TLS 1.3 full handshake: one (RFC 8446, Figure 1). Resuming with a PSK: still one, without
 *   the certificate (Figure 3). With 0-RTT early data the request rides on the first flight
 *   (Section 2.3) and can be replayed (Section 8).
 */

export type TlsVersion = "1.2" | "1.3";

export interface Connection {
  readonly tls: TlsVersion;
  /** The client offers a session from an earlier connection and the server accepts it. */
  readonly resumed: boolean;
  /** TLS 1.3 only: the request is sent as 0-RTT early data. Needs a resumed session. */
  readonly earlyData: boolean;
}

/** One flight of handshake messages, as the RFC figures name them. */
export interface Flight {
  readonly from: "client" | "server";
  readonly messages: readonly string[];
}

/** The TLS flights before the client's first application data, in order. */
export function tlsFlights(connection: Connection): Flight[] {
  const { tls, resumed, earlyData } = connection;
  if (earlyData && (tls !== "1.3" || !resumed)) {
    throw new Error("early data needs a resumed TLS 1.3 session");
  }
  if (tls === "1.2") {
    return resumed
      ? [
          { from: "client", messages: ["ClientHello"] },
          { from: "server", messages: ["ServerHello", "ChangeCipherSpec", "Finished"] },
        ]
      : [
          { from: "client", messages: ["ClientHello"] },
          {
            from: "server",
            messages: ["ServerHello", "Certificate", "ServerKeyExchange", "ServerHelloDone"],
          },
          { from: "client", messages: ["ClientKeyExchange", "ChangeCipherSpec", "Finished"] },
          { from: "server", messages: ["ChangeCipherSpec", "Finished"] },
        ];
  }
  const hello = earlyData ? ["ClientHello", "early data"] : ["ClientHello"];
  return [
    { from: "client", messages: hello },
    {
      from: "server",
      messages: resumed
        ? ["ServerHello", "EncryptedExtensions", "Finished"]
        : ["ServerHello", "EncryptedExtensions", "Certificate", "CertificateVerify", "Finished"],
    },
  ];
}

/**
 * Round trips the TLS handshake adds before the client can send its request: every
 * client-to-server-and-back pair before the client's last flight. With early data the
 * request is already in the first flight.
 */
export function tlsRoundTrips(connection: Connection): number {
  if (connection.earlyData) return 0;
  const flights = tlsFlights(connection);
  return flights.filter((flight) => flight.from === "server").length;
}

/**
 * Time from the start of connect() to the first byte of the response for one small request
 * on a new connection: TCP, TLS, then the request's own round trip. With early data the
 * request goes with the ClientHello, so the handshake adds nothing.
 */
export function firstByteMs(rttMs: number, connection: Connection): number {
  return (1 + tlsRoundTrips(connection) + 1) * rttMs;
}
