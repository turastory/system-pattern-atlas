import type { SequenceSceneId } from "@/entities/pattern/catalog/tls-handshake/TlsHandshakeScene";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/tls-handshake.tsv
// 기록한 실행: research/verify/tls-handshake/run.sh (results.tsv, nginx-access.log, verifiedRun.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model sequence diagram, or "run" for the recorded timings. */
  readonly scene: SequenceSceneId | "run";
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "TLS 핸드셰이크",
        gloss:
          "클라이언트와 서버가 프로토콜 버전과 암호 방식을 정하고, 상대를 인증하고, 공유 키를 만드는 과정입니다.",
      },
      {
        term: "TCP 핸드셰이크",
        gloss: "TCP 연결을 맺으려고 SYN, SYN-ACK, ACK를 주고받는 절차입니다.",
        slug: "tcp-handshake",
      },
      {
        term: "TLS 1.3",
        gloss:
          "2018년 RFC 8446으로 정의된 TLS 버전입니다. 전체 핸드셰이크가 왕복 한 번이고, ServerHello 뒤의 핸드셰이크 메시지를 암호화합니다.",
      },
      {
        term: "세션 재개",
        gloss: "이전 핸드셰이크에서 맺은 비밀로 새 연결의 핸드셰이크를 줄이는 방법입니다.",
      },
      {
        term: "0-RTT",
        gloss:
          "TLS 1.3에서 재개하는 클라이언트가 첫 메시지에 애플리케이션 데이터를 실어 보내는 방법입니다. early data라고도 합니다.",
      },
      {
        term: "연결 재사용",
        gloss: "TLS 연결을 닫지 않고 다음 요청에 다시 써서 핸드셰이크를 아예 건너뛰는 방법입니다.",
        slug: "http-keep-alive",
      },
    ],
    chapters: [
      {
        keyword: "TLS 핸드셰이크",
        title: "TCP 연결 뒤에 인증서와 키 합의하기",
        scene: "full12",
        body: [
          "HTTPS 연결은 **TCP 핸드셰이크**가 끝난 뒤 **TLS 핸드셰이크**를 시작합니다. RFC 8446은 이 과정에서 두 쪽이 프로토콜 버전과 암호 알고리즘을 정하고, 필요하면 서로를 인증하고, 공유 키를 만든다고 설명합니다.",
          "TLS 1.2의 전체 핸드셰이크는 왕복 두 번입니다. 클라이언트의 ClientHello에 서버가 ServerHello, Certificate, ServerKeyExchange, ServerHelloDone으로 답합니다. 클라이언트가 ClientKeyExchange와 Finished를 보내고 서버의 Finished를 받은 뒤에야 요청을 보냅니다(RFC 5246 Figure 1).",
          "이 시뮬레이션에서 왕복이 50 ms이면 첫 응답은 TCP 한 번, TLS 두 번, 요청 한 번의 왕복을 더한 200 ms에 옵니다. 기록한 실행에서 nginx 1.30.8과 curl로 잰 TLS 1.2 새 연결은 TLS 완료까지 158.3 ms, 첫 응답까지 210.9 ms였습니다(중앙값).",
        ],
        note: {
          kind: "limit",
          text: "새 연결마다 요청 전에 왕복 세 번을 씁니다. 그렇다면 키 합의에 쓸 값을 첫 메시지에 미리 실어 보내면 어떨까요?",
        },
      },
      {
        keyword: "TLS 1.3",
        title: "키 공유를 먼저 보내 왕복 한 번 줄이기",
        scene: "full13",
        body: [
          "**TLS 1.3**의 전체 핸드셰이크는 왕복 한 번입니다. 클라이언트가 ClientHello에 키 공유(key_share)를 함께 보내면, 서버는 한 번의 응답에 ServerHello, EncryptedExtensions, Certificate, CertificateVerify, Finished를 담습니다. 클라이언트는 자기 Finished와 함께 바로 요청을 보냅니다(RFC 8446 Figure 1).",
          "ServerHello 뒤의 핸드셰이크 메시지는 모두 암호화됩니다. nginx는 1.23.4부터 TLSv1.3을 기본으로 켭니다.",
          "이 시뮬레이션에서 첫 응답은 150 ms에 옵니다. 기록한 실행에서 TLS 1.3 새 연결은 TLS 완료까지 107.7 ms, 첫 응답까지 159.7 ms로, TLS 1.2보다 왕복 한 번만큼 빨랐습니다.",
        ],
        note: {
          kind: "limit",
          text: "그래도 새 연결마다 서버는 인증서를 보내고 서명합니다. 그렇다면 이전 연결에서 맺은 비밀을 다시 쓸 수는 없을까요?",
        },
      },
      {
        keyword: "세션 재개",
        title: "이전 세션으로 인증서 건너뛰기",
        scene: "resumed13",
        body: [
          "**세션 재개**는 이전 핸드셰이크에서 맺은 비밀로 새 연결을 엽니다. TLS 1.2에서 서버가 세션 ID 캐시에서 세션을 찾으면, 인증서와 키 교환 없이 Finished만 주고받는 축약 핸드셰이크로 왕복이 한 번이 됩니다(RFC 5246 Figure 2). 세션 티켓(RFC 5077)을 쓰면 서버 대신 클라이언트가 세션 상태를 들고 있습니다.",
          "TLS 1.3은 이전 연결에서 NewSessionTicket으로 받은 PSK로 재개합니다. 서버가 PSK로 인증하므로 Certificate와 CertificateVerify를 보내지 않지만, 왕복은 여전히 한 번입니다(RFC 8446 Figure 3).",
          "기록한 실행에서 TLS 1.2 재개는 TLS 완료까지 104.0 ms로 새 연결(158.3 ms)보다 왕복 한 번 빨랐습니다. TLS 1.3 재개는 105.6 ms로 새 연결(107.7 ms)과 거의 같았습니다. nginx는 __ssl_session_cache__에 세션을 저장하고 __ssl_session_tickets__(기본 on)로 티켓 재개를 받으며, 여러 서버가 같은 티켓을 받으려면 __ssl_session_ticket_key__로 같은 키를 나눠야 합니다.",
        ],
        note: {
          kind: "limit",
          text: "TLS 1.3에서는 재개해도 요청 전에 왕복 한 번이 남습니다. 그렇다면 요청을 첫 메시지에 함께 실어 보내면 어떨까요?",
        },
      },
      {
        keyword: "0-RTT",
        title: "첫 메시지에 요청 싣기",
        scene: "replay",
        body: [
          "TLS 1.3은 PSK를 공유한 클라이언트가 첫 메시지에 데이터를 실어 보내게 합니다. 이것이 **0-RTT** 데이터(early data)입니다. 요청이 ClientHello와 함께 가므로 TLS 핸드셰이크가 첫 응답을 늦추지 않습니다.",
          "RFC 8446은 0-RTT 데이터가 순방향 비밀성이 없고, 연결 사이의 재전송(replay)을 막는 보장도 없다고 경고합니다. nginx는 세션 재개를 방해한다는 이유로 OpenSSL의 재전송 방지를 끄고, __$ssl_early_data__ 변수로 애플리케이션이 막으라고 안내합니다. RFC 8470은 early data로 온 요청을 안전하게 처리할 수 없으면 425(Too Early)로 거절하게 합니다.",
          "기록한 실행에서 openssl s_client로 저장한 세션 하나를 두 번 써서 같은 GET을 early data로 보냈고, nginx는 두 번 모두 받아 200으로 답했습니다. 이 페이지의 nginx.conf는 early data로 온 POST를 425로 거절했습니다. 이 장면은 같은 첫 메시지가 두 번 받아들여지는 모습입니다.",
        ],
        note: {
          kind: "cost",
          text: "0-RTT는 두 번 실행돼도 괜찮은 요청에만 씁니다. 그렇다면 핸드셰이크를 아예 다시 하지 않을 수는 없을까요?",
        },
      },
      {
        keyword: "연결 재사용",
        title: "열린 연결로 핸드셰이크 없이 보내기",
        scene: "run",
        body: [
          "TLS 연결을 닫지 않고 다음 요청에 쓰면 TCP와 TLS 핸드셰이크가 모두 빠집니다. 이것이 **연결 재사용**입니다.",
          "기록한 실행에서 curl이 열린 연결로 보낸 요청은 53.3 ms 만에 첫 응답을 받아 왕복 한 번이었습니다. 새 연결은 TLS 1.3으로 159.7 ms, TLS 1.2로 210.9 ms였습니다.",
          "nginx는 keep-alive 연결 하나로 받는 요청 수를 __keepalive_requests__(기본 1000)로 제한합니다. 연결별 메모리를 풀려면 연결을 주기적으로 닫아야 하기 때문입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "TLS handshake",
        gloss:
          "The exchange in which client and server negotiate a protocol version and cipher, authenticate each other if needed, and establish shared keys.",
      },
      {
        term: "TCP handshake",
        gloss: "The exchange of SYN, SYN-ACK and ACK that establishes a TCP connection.",
        slug: "tcp-handshake",
      },
      {
        term: "TLS 1.3",
        gloss:
          "The TLS version defined in RFC 8446 (2018). Its full handshake takes one round trip, and handshake messages after the ServerHello are encrypted.",
      },
      {
        term: "Session resumption",
        gloss:
          "Using a secret from an earlier handshake to shorten the handshake of a new connection.",
      },
      {
        term: "0-RTT",
        gloss:
          "In TLS 1.3, a resuming client sending application data in its first flight. Also called early data.",
      },
      {
        term: "Connection reuse",
        gloss:
          "Keeping a TLS connection open for the next request, skipping the handshake entirely.",
        slug: "http-keep-alive",
      },
    ],
    chapters: [
      {
        keyword: "TLS handshake",
        title: "Agree on a certificate and keys after TCP connects",
        scene: "full12",
        body: [
          "An HTTPS connection starts the **TLS handshake** once the **TCP handshake** is done. RFC 8446 says that in this exchange the peers negotiate a protocol version, select cryptographic algorithms, optionally authenticate each other, and establish shared secret keying material.",
          "A full TLS 1.2 handshake takes two round trips. The server answers the client's ClientHello with ServerHello, Certificate, ServerKeyExchange and ServerHelloDone. Only after sending ClientKeyExchange and Finished and receiving the server's Finished does the client send its request (RFC 5246, Figure 1).",
          "In this simulation, with a 50 ms round trip, the first response arrives at 200 ms: one round trip for TCP, two for TLS and one for the request. In the recorded run with nginx 1.30.8 and curl, a new TLS 1.2 connection finished TLS at 158.3 ms and got its first byte at 210.9 ms (medians).",
        ],
        note: {
          kind: "limit",
          text: "Every new connection spends three round trips before the request. So what if the values for key agreement went out in the first message?",
        },
      },
      {
        keyword: "TLS 1.3",
        title: "Send the key share first and save a round trip",
        scene: "full13",
        body: [
          "A full **TLS 1.3** handshake takes one round trip. The client sends a key share (key_share) with its ClientHello, and the server answers in one flight with ServerHello, EncryptedExtensions, Certificate, CertificateVerify and Finished. The client sends its request right away together with its own Finished (RFC 8446, Figure 1).",
          "All handshake messages after the ServerHello are encrypted. nginx enables TLSv1.3 by default since 1.23.4.",
          "In this simulation the first response arrives at 150 ms. In the recorded run a new TLS 1.3 connection finished TLS at 107.7 ms and got its first byte at 159.7 ms, one round trip faster than TLS 1.2.",
        ],
        note: {
          kind: "limit",
          text: "The server still sends and signs its certificate on every new connection. So could a secret from an earlier connection be used again?",
        },
      },
      {
        keyword: "Session resumption",
        title: "Skip the certificate with an earlier session",
        scene: "resumed13",
        body: [
          "**Session resumption** opens a new connection with a secret from an earlier handshake. In TLS 1.2, when the server finds the session in its session ID cache, an abbreviated handshake exchanges only Finished messages, without certificate or key exchange, and takes one round trip (RFC 5246, Figure 2). With session tickets (RFC 5077) the client holds the session state instead of the server.",
          "TLS 1.3 resumes with a PSK the client got in a NewSessionTicket on an earlier connection. As the server authenticates with the PSK, it sends no Certificate or CertificateVerify, but the handshake still takes one round trip (RFC 8446, Figure 3).",
          "In the recorded run a resumed TLS 1.2 connection finished TLS at 104.0 ms, one round trip faster than a new one (158.3 ms). A resumed TLS 1.3 connection took 105.6 ms, about the same as a new one (107.7 ms). nginx stores sessions in __ssl_session_cache__ and accepts ticket resumption with __ssl_session_tickets__ (on by default); for several servers to accept the same tickets, they must share a key through __ssl_session_ticket_key__.",
        ],
        note: {
          kind: "limit",
          text: "Even resumed, TLS 1.3 leaves one round trip before the request. So what if the request went in the first message?",
        },
      },
      {
        keyword: "0-RTT",
        title: "Send the request in the first message",
        scene: "replay",
        body: [
          "TLS 1.3 lets a client that shares a PSK send data in its first flight. This is **0-RTT** data (early data). The request travels with the ClientHello, so the TLS handshake does not delay the first response.",
          "RFC 8446 warns that 0-RTT data is not forward secret and that there are no guarantees of non-replay between connections. nginx turns off OpenSSL's replay protection because it interferes with session resumption, and says to use the __$ssl_early_data__ variable to protect the application. RFC 8470 has a server reject a request sent in early data with 425 (Too Early) when it cannot be processed safely.",
          "In the recorded run, openssl s_client used one saved session twice to send the same GET as early data, and nginx accepted both and answered 200. This page's nginx.conf rejected a POST sent as early data with 425. The scene shows the same first flight accepted twice.",
        ],
        note: {
          kind: "cost",
          text: "Use 0-RTT only for requests that are safe to run twice. So could the handshake be skipped altogether?",
        },
      },
      {
        keyword: "Connection reuse",
        title: "Send on an open connection without a handshake",
        scene: "run",
        body: [
          "Sending the next request on a TLS connection that stayed open skips both the TCP and the TLS handshake. This is **connection reuse**.",
          "In the recorded run, a request curl sent on an open connection got its first byte in 53.3 ms, one round trip. New connections took 159.7 ms with TLS 1.3 and 210.9 ms with TLS 1.2.",
          "nginx limits the requests served through one keep-alive connection with __keepalive_requests__ (default 1000), because closing connections periodically is necessary to free per-connection memory.",
        ],
      },
    ],
  },
};
