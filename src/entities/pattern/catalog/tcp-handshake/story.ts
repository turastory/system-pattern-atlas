import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/tcp-handshake.tsv
// 기록한 실행: research/verify/tcp-handshake/run.sh (results.tsv, verifiedRun.ts)

/** Which scene a chapter loops: model timelines, or the recorded run. */
export type SceneId = "handshake" | "reuse" | "timeWait" | "queue" | "syn";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SceneId;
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
        term: "3방향 핸드셰이크",
        gloss: "TCP 연결을 맺으려고 SYN, SYN-ACK, ACK 세그먼트 세 개를 주고받는 절차입니다.",
      },
      {
        term: "왕복 시간",
        gloss: "패킷이 상대에게 갔다가 응답이 돌아오기까지 걸리는 시간입니다. RTT라고 줄여 씁니다.",
      },
      {
        term: "연결 재사용",
        gloss: "응답을 받은 연결을 닫지 않고 다음 요청에 다시 쓰는 방법입니다.",
        slug: "http-keep-alive",
      },
      {
        term: "TIME_WAIT",
        gloss: "연결을 먼저 닫은 쪽이 닫은 뒤에도 그 연결을 한동안 기억해 두는 TCP 상태입니다.",
      },
      {
        term: "accept 큐",
        gloss:
          "핸드셰이크가 끝났지만 애플리케이션이 아직 accept()로 가져가지 않은 연결이 기다리는 큐입니다.",
      },
      {
        term: "SYN 재전송",
        gloss: "응답이 오지 않은 SYN을 재전송 타이머가 끝날 때마다 다시 보내는 동작입니다.",
      },
    ],
    chapters: [
      {
        keyword: "3방향 핸드셰이크",
        title: "데이터 전에 SYN, SYN-ACK, ACK 주고받기",
        scene: "handshake",
        body: [
          "TCP 연결은 **3방향 핸드셰이크**로 시작합니다. 클라이언트가 SYN을 보내고, 서버가 SYN-ACK으로 답하고, 클라이언트가 ACK를 보냅니다. RFC 9293은 이 절차가 필요한 주된 이유를 오래된 중복 연결 요청이 혼란을 일으키지 않게 하는 것이라고 설명합니다.",
          "클라이언트는 SYN-ACK을 받으면 ESTABLISHED 상태가 되고, 마지막 ACK와 같은 순서 번호로 바로 데이터를 보낼 수 있습니다. 그래서 새 연결은 요청을 보내기 전에 **왕복 시간**(RTT) 한 번을 씁니다.",
          "이 장면은 왕복 50 ms인 네트워크입니다. 이 시뮬레이션에서 connect()는 50 ms에 돌아오고 첫 응답은 100 ms에 옵니다. 기록한 실행에서 netem으로 왕복을 50 ms로 맞춘 두 컨테이너 사이 connect()의 중앙값은 51.8 ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "요청마다 연결을 새로 맺으면 요청마다 이 왕복을 한 번 더 치릅니다. 그렇다면 연결을 열어 두고 다시 쓰면 어떨까요?",
        },
      },
      {
        keyword: "연결 재사용",
        title: "열어 둔 연결로 핸드셰이크 건너뛰기",
        scene: "reuse",
        body: [
          "응답을 받은 연결을 닫지 않고 다음 요청에 쓰면 핸드셰이크 왕복이 사라집니다. 이것이 **연결 재사용**입니다. HTTP/1.1은 기본으로 영속 연결을 써서 한 연결로 여러 요청과 응답을 주고받고, HTTP 클라이언트와 [커넥션 풀링](connection-pooling)이 열린 연결을 모아 둡니다.",
          "이 시뮬레이션에서 작은 요청 3개는 매번 새 연결이면 300 ms, 연결 하나를 다시 쓰면 200 ms 걸립니다. 기록한 실행에서 요청 하나의 중앙값은 새 연결로 104.2 ms, 열어 둔 연결로 52.3 ms였습니다.",
          "재사용은 클라이언트가 연결을 남겨 둘 때만 일어납니다. Go의 __http.Transport__는 호스트마다 유휴 연결을 기본 2개(DefaultMaxIdleConnsPerHost)까지만 남깁니다.",
        ],
        note: {
          kind: "cost",
          text: "열어 둔 연결도 언젠가 닫히고, 먼저 닫은 쪽에는 그 연결의 흔적이 남습니다. 그렇다면 연결을 자주 열고 닫는 클라이언트에는 무엇이 쌓일까요?",
        },
      },
      {
        keyword: "TIME_WAIT",
        title: "먼저 닫은 쪽에 남는 TIME_WAIT",
        scene: "timeWait",
        body: [
          "연결을 먼저 닫은 쪽은 **TIME_WAIT** 상태로 남습니다. RFC 9293은 그 시간을 2MSL로 정하고, MSL을 2분으로 둡니다. Linux는 이 상태를 60초 유지합니다(__TCP_TIMEWAIT_LEN__).",
          "RFC 9293은 연결을 소켓 쌍으로 정의합니다. 같은 서버 주소와 포트로 가는 연결은 클라이언트의 로컬 포트로 구분되고, Linux의 로컬 포트 범위(__ip_local_port_range__)는 기본 32768부터 60999까지입니다. __tcp_tw_reuse__ 기본값 2는 루프백 연결에서만 TIME_WAIT 소켓을 새 연결에 다시 씁니다. 계산하면 같은 서버로 1초에 470개(28,232개를 60초로 나눈 값)가 넘는 연결을 열고 닫는 클라이언트는 TIME_WAIT 소켓으로 이 범위를 채웁니다.",
          "이 장면은 연결 300개를 100 ms마다 하나씩 닫습니다. 이 시뮬레이션에서 TIME_WAIT 소켓은 30초에 300개가 되고, 마지막 연결을 닫고 60초가 지나야 0이 됩니다. 기록한 실행에서 클라이언트가 먼저 닫는 연결 300개를 만들자 클라이언트의 TIME_WAIT 소켓이 74개에서 373개로 늘었고, 70초 뒤에는 0개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "연결을 재사용하면 이 비용이 줄어듭니다. 그래도 새 연결이 한꺼번에 몰리는 때가 있습니다. 서버가 연결을 가져가는 속도보다 새 연결이 빨리 오면 어떻게 될까요?",
        },
      },
      {
        keyword: "accept 큐",
        title: "꽉 찬 accept 큐에서 버려지는 SYN",
        scene: "queue",
        body: [
          "핸드셰이크는 커널이 처리하고, 애플리케이션은 끝난 연결을 accept()로 가져갑니다. listen()의 backlog는 완전히 맺어진 연결이 기다리는 **accept 큐**의 길이입니다. backlog가 __net.core.somaxconn__보다 크면 그 값으로 잘리고, somaxconn의 기본값은 Linux 5.4부터 4096, 그 전에는 128이었습니다.",
          "Cloudflare는 accept 큐가 가득 차면 커널이 들어오는 SYN과 핸드셰이크의 마지막 ACK를 버린다고 설명합니다. 버린 횟수는 TcpExt의 __ListenOverflows__와 __ListenDrops__ 카운터에 쌓입니다. __tcp_abort_on_overflow__를 켜면 버리는 대신 연결을 리셋하며, 기본값은 꺼짐입니다.",
          "기록한 실행에서 서버의 somaxconn을 8로 두고, 서버가 3초 동안 accept()를 멈춘 사이 50 ms마다 연결 40개를 열었습니다. 처음 연결 10개는 connect()가 51 ms 안팎에 끝났고, 그중 9개는 멈춤이 끝난 뒤에야 첫 응답을 받았습니다. 나머지 30개의 connect()는 1개가 1.1초, 21개가 2.1초, 8개가 3.1초 근처에 끝났고, ListenOverflows는 67 늘었습니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트는 오류를 받지 않고 기다리기만 합니다. 그렇다면 기다리는 시간은 왜 1초 단위로 늘어날까요?",
        },
      },
      {
        keyword: "SYN 재전송",
        title: "1초부터 늘어나는 SYN 재전송 간격",
        scene: "syn",
        body: [
          "응답이 없는 SYN은 재전송 타이머가 끝나면 다시 보냅니다. 이것이 **SYN 재전송**입니다. RFC 6298은 RTT를 재기 전의 재전송 타임아웃을 1초로 두라고 권고합니다. Linux 6.5부터는 __tcp_syn_linear_timeouts__(기본 4) 때문에 연결을 여는 쪽의 SYN 재전송 간격이 1, 1, 1, 1, 1, 2, 4초로, 처음 다섯 번은 1초이고 그 뒤로 두 배씩 늘어납니다. 그 전 커널은 1, 2, 4초처럼 처음부터 두 배씩 늘렸습니다. __tcp_syn_retries__ 기본값 6에서 마지막 재전송은 67초에 나가고, 연결은 131초에 실패합니다(6.5 전에는 63초와 127초).",
          "기록한 실행(Linux 6.8)에서 서버가 9초 동안 accept()를 멈추자, 큐에 들지 못한 연결 20개의 connect()가 12개는 7.2초, 8개는 11.3초 근처에 끝났습니다. 1초 간격 재전송 다섯 번 뒤 2초, 4초 간격으로 7초와 11초에 나간 SYN이 받아들여진 것으로, 기록한 값은 이 시점에 왕복 한 번을 더한 값보다 0.2초쯤 늦었습니다.",
          "connect() 시간이 RTT가 아니라 1초 단위로 뛰면 SYN이 버려졌다는 뜻입니다. 커널이 131초를 기다리기 전에 애플리케이션의 연결 [타임아웃](timeout)이 먼저 끝나도록 둡니다.",
        ],
        note: {
          kind: "cost",
          text: "연결 타임아웃을 1초보다 짧게 두면 SYN 하나만 잃어도 첫 재전송 전에 연결이 실패합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Three-way handshake",
        gloss:
          "The exchange of three segments, SYN, SYN-ACK and ACK, that establishes a TCP connection.",
      },
      {
        term: "Round-trip time",
        gloss: "The time for a packet to reach the other side and its reply to come back, or RTT.",
      },
      {
        term: "Connection reuse",
        gloss: "Keeping a connection open after its response and sending the next request on it.",
        slug: "http-keep-alive",
      },
      {
        term: "TIME-WAIT",
        gloss:
          "The TCP state in which the side that closed first keeps remembering the connection for a while.",
      },
      {
        term: "Accept queue",
        gloss:
          "The queue of connections whose handshake has finished but that the application has not yet taken with accept().",
      },
      {
        term: "SYN retransmission",
        gloss: "Sending an unanswered SYN again each time the retransmission timer expires.",
      },
    ],
    chapters: [
      {
        keyword: "Three-way handshake",
        title: "Exchange SYN, SYN-ACK and ACK before any data",
        scene: "handshake",
        body: [
          "A TCP connection starts with a **three-way handshake**. The client sends a SYN, the server answers with a SYN-ACK, and the client sends an ACK. RFC 9293 says the principal reason for the handshake is to prevent old duplicate connection initiations from causing confusion.",
          "The client reaches ESTABLISHED when the SYN-ACK arrives, and it can send data right away with the same sequence number as its final ACK. So a new connection spends one **round-trip time** (RTT) before the request goes out.",
          "This scene is a network with a 50 ms round trip. In this simulation connect() returns at 50 ms and the first response arrives at 100 ms. In the recorded run, between two containers with netem set to a 50 ms round trip, the median connect() took 51.8 ms.",
        ],
        note: {
          kind: "limit",
          text: "A new connection for every request pays this round trip again on every request. So what if the connection stayed open and was used again?",
        },
      },
      {
        keyword: "Connection reuse",
        title: "Skip the handshake on a connection kept open",
        scene: "reuse",
        body: [
          "Sending the next request on a connection that stayed open removes the handshake round trip. This is **connection reuse**. HTTP/1.1 defaults to persistent connections that carry several requests and responses, and HTTP clients and [connection pooling](connection-pooling) keep open connections around.",
          "In this simulation three small requests take 300 ms on a new connection each and 200 ms on one reused connection. In the recorded run the median request took 104.2 ms on a new connection and 52.3 ms on a connection kept open.",
          "Reuse happens only while the client keeps the connection. Go's __http.Transport__ keeps at most 2 idle connections per host by default (DefaultMaxIdleConnsPerHost).",
        ],
        note: {
          kind: "cost",
          text: "A connection kept open still closes some day, and the side that closes first keeps a trace of it. So what piles up on a client that opens and closes connections often?",
        },
      },
      {
        keyword: "TIME-WAIT",
        title: "TIME-WAIT left on the side that closes first",
        scene: "timeWait",
        body: [
          "The side that closes a connection first stays in **TIME-WAIT**. RFC 9293 sets that time to 2 MSL and takes the MSL to be 2 minutes. Linux keeps the state for 60 seconds (__TCP_TIMEWAIT_LEN__).",
          "RFC 9293 defines a connection by a pair of sockets. Connections to the same server address and port differ only in the client's local port, and the Linux local port range (__ip_local_port_range__) is 32768 to 60999 by default. With __tcp_tw_reuse__ at its default of 2, TIME-WAIT sockets are reused for new connections only on loopback. By that arithmetic, a client that opens and closes more than 470 connections a second to one server (28,232 ports over 60 seconds) fills the range with TIME-WAIT sockets.",
          "This scene closes 300 connections, one every 100 ms. In this simulation the TIME-WAIT sockets reach 300 at 30 seconds and drop to 0 only 60 seconds after the last close. In the recorded run, 300 connections closed by the client first raised the client's TIME-WAIT sockets from 74 to 373, and 70 seconds later there were 0.",
        ],
        note: {
          kind: "limit",
          text: "Reusing connections cuts this cost. Still, new connections sometimes arrive all at once. So what happens when they come faster than the server takes them?",
        },
      },
      {
        keyword: "Accept queue",
        title: "SYNs dropped at a full accept queue",
        scene: "queue",
        body: [
          "The kernel runs the handshake, and the application takes finished connections with accept(). The listen() backlog is the length of the **accept queue**, where completely established connections wait. A backlog larger than __net.core.somaxconn__ is capped to it, and somaxconn defaults to 4096 since Linux 5.4 and to 128 before.",
          "Cloudflare explains that when the accept queue is full, the kernel drops inbound SYNs and the final ACK of the handshake. The drops are counted in the TcpExt __ListenOverflows__ and __ListenDrops__ counters. With __tcp_abort_on_overflow__ on, the kernel resets those connections instead; it is off by default.",
          "In the recorded run the server's somaxconn was 8, and while the server stopped calling accept() for 3 seconds, the client opened 40 connections, one every 50 ms. The first 10 finished connect() in about 51 ms, and 9 of them got their first response only after the pause. Of the other 30, connect() finished near 1.1 s for 1, 2.1 s for 21 and 3.1 s for 8, and ListenOverflows rose by 67.",
        ],
        note: {
          kind: "limit",
          text: "The client gets no error and only waits. So why does the wait grow in steps of one second?",
        },
      },
      {
        keyword: "SYN retransmission",
        title: "SYN retransmissions from 1 s apart",
        scene: "syn",
        body: [
          "An unanswered SYN is sent again when the retransmission timer expires. This is **SYN retransmission**. RFC 6298 says the retransmission timeout should be 1 second until a round-trip time has been measured. Since Linux 6.5, __tcp_syn_linear_timeouts__ (default 4) makes the SYN retransmission timeouts of an active open 1, 1, 1, 1, 1, 2, 4 seconds: the first five are 1 second, then they double. Earlier kernels doubled from the start, as in 1, 2, 4 seconds. With the default __tcp_syn_retries__ of 6, the last retransmission goes out at 67 seconds and the connection attempt fails at 131 seconds (63 and 127 seconds before 6.5).",
          "In the recorded run (Linux 6.8), the server stopped calling accept() for 9 seconds, and of the 20 connections that missed the queue, connect() finished near 7.2 s for 12 and near 11.3 s for 8. Those are the SYNs sent at 7 s and 11 s, 2 s and 4 s apart after five retransmissions 1 s apart; the recorded times are about 0.2 s later than those send times plus one round trip.",
          "When connect() time jumps in whole seconds instead of the RTT, SYNs were dropped. Set the application's connect [timeout](timeout) so that it ends before the kernel's 131 seconds.",
        ],
        note: {
          kind: "cost",
          text: "A connect timeout below 1 second fails the connection before the first retransmission when a single SYN is lost.",
        },
      },
    ],
  },
};
