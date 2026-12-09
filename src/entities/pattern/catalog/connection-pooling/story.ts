import type { SceneId } from "@/entities/pattern/catalog/connection-pooling/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/connection-pooling.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/connection-pooling에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정, 같은 이미지의 PgBouncer 1.26, 호스트의 Node 24 클라이언트).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "백엔드 프로세스",
        gloss:
          "PostgreSQL이 클라이언트 연결 하나마다 띄우는 서버 프로세스입니다. postmaster가 연결 요청마다 새로 만듭니다.",
      },
      {
        term: "커넥션 풀",
        gloss: "연 DB 연결을 닫지 않고 두었다가 다음 요청에 빌려주고 돌려받는 장치입니다.",
      },
      {
        term: "max_connections",
        gloss:
          "PostgreSQL이 동시에 받는 연결 수의 상한입니다. 기본값은 보통 100이고 서버 시작 때만 바꿀 수 있습니다.",
      },
      {
        term: "리틀의 법칙",
        gloss: "시스템 안의 평균 항목 수는 평균 도착률과 평균 체류 시간의 곱이라는 관계입니다.",
        slug: "littles-law",
      },
      {
        term: "트랜잭션 풀링",
        gloss:
          "PgBouncer가 서버 연결을 트랜잭션 하나 동안만 클라이언트에 내주는 모드입니다. 트랜잭션이 끝나면 연결은 풀로 돌아갑니다.",
      },
    ],
    chapters: [
      {
        keyword: "백엔드 프로세스",
        title: "요청마다 연결 열기",
        scene: "connect",
        body: [
          "가장 단순한 코드는 요청이 올 때마다 DB 연결을 열고, 쿼리 하나를 보내고, 닫습니다. PostgreSQL은 연결 요청마다 postmaster가 **백엔드 프로세스**를 새로 띄우는 구조입니다. PostgreSQL 17은 비밀번호를 기본값인 SCRAM-SHA-256으로 저장하고, 해시를 기본 4096번 반복 계산해 만듭니다. 기록한 실행의 로그인도 이 인증을 거쳤습니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12(기본 설정)에 호스트의 Node 클라이언트가 요청 200개를 차례로 보냈습니다. 연결 열기는 p50 2.9ms, SELECT 1은 p50 0.4ms였고, 200개에 969ms가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "요청 시간 대부분이 연결을 여는 데 듭니다. 한 번 연 연결을 다음 요청이 다시 쓰면 어떨까요?",
        },
      },
      {
        keyword: "커넥션 풀",
        title: "연결을 빌려 쓰고 돌려주기",
        scene: "pool",
        body: [
          "**커넥션 풀**은 연 연결을 닫지 않고 두었다가 다음 요청에 빌려줍니다. node-postgres 문서는 새 클라이언트 연결의 핸드셰이크가 20~30ms 걸릴 수 있다고 설명하고, pg.Pool의 max 기본값은 10입니다. 빌린 연결은 쿼리가 실패해도 돌려줘야 합니다. 돌려주지 않으면 풀이 비어 버립니다.",
          "이 페이지의 __Pool__로 같은 요청 200개를 보내자 연결은 1개만 열렸고 91ms가 걸렸습니다. 왕복을 약 3~4ms로 늘린 프록시를 거치면 연결 열기가 p50 16ms로 늘어, 요청마다 연결하면 4.4초, 풀로는 962ms였습니다.",
          "워커 50개가 동시에 요청 2000개를 보낸 실행도 기록했습니다. 요청마다 연결하면 백엔드가 최대 33개까지 늘고 초당 1431건을 처리했습니다. 풀(max 10)은 백엔드 10개로 초당 20890건을 처리했습니다.",
        ],
        note: {
          kind: "cost",
          text: "풀은 인스턴스마다 따로 있습니다. 인스턴스를 늘리면 DB가 받아야 할 연결도 그만큼 늘어납니다. DB는 연결을 몇 개까지 받을까요?",
        },
      },
      {
        keyword: "max_connections",
        title: "풀 크기의 합을 서버 한도 아래로 맞추기",
        scene: "instances",
        body: [
          "PostgreSQL **max_connections**는 동시에 받는 연결 수의 상한이고 기본값은 보통 100입니다. 서버 시작 때만 바꿀 수 있습니다. 그중 superuser_reserved_connections(기본 3)개는 남은 슬롯이 그만큼일 때 슈퍼유저만 씁니다.",
          "인스턴스 12개가 각자 풀 10개를 채우자 연결 120개가 필요했습니다. 측정용 슈퍼유저 연결이 일반 슬롯 하나를 쓰고 있어 96개가 열렸고, 나머지 24개는 SQLSTATE 53300으로 거절됐습니다. 슈퍼유저는 그 뒤에도 예약 슬롯으로 접속했습니다.",
        ],
        note: {
          kind: "limit",
          text: "인스턴스 수와 풀 크기의 곱이 서버 한도를 넘으면 연결부터 실패합니다. 반대로 풀을 작게 잡으면 요청이 연결을 기다립니다. 풀 크기는 어떻게 정할까요?",
        },
      },
      {
        keyword: "리틀의 법칙",
        title: "풀 크기를 어림하고 기다림에 상한 두기",
        scene: "little",
        body: [
          "**리틀의 법칙**은 시스템 안의 평균 항목 수가 평균 도착률과 평균 체류 시간의 곱이라는 관계입니다(L = λW). 풀에 대입하면 사용 중인 연결 수는 초당 요청 수와 연결을 쥐는 시간의 곱입니다.",
          "기록한 실행에서 풀 max 5에 20ms짜리 쿼리(pg_sleep)를 보냈습니다. 초당 150건이면 150 × 22.8ms = 3.4개가 필요하고, 측정한 평균 사용 수는 3.5개였습니다. 연결 대기는 p50 0ms였습니다.",
          "이 실행에서 초당 220건은 5.2개가 필요해 한도를 넘었고, 대기 p50이 70ms가 됐습니다. 초당 300건은 7.0개가 필요했고, 900건 중 220건이 acquireTimeoutMillis(200ms)를 넘겨 실패했습니다. 이 페이지의 Pool은 이 값이 0이면 끝없이 기다립니다. 기다림에 상한을 두는 것이 [타임아웃](timeout)이고, 풀이 바닥나 요청이 실패하는 장애는 [커넥션 풀 고갈](connection-pool-exhaustion)에서 다룹니다.",
          "HikariCP 위키는 커넥션을 기다리는 스레드가 늘 있는 작은 풀을 권하고, 시작점으로 (코어 수 × 2) + 유효 스핀들 수를 제시합니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트마다 서버 연결을 하나씩 두면 클라이언트가 늘수록 서버 한도에 가까워집니다. 서버 연결을 트랜잭션 동안만 빌려주면 어떨까요?",
        },
      },
      {
        keyword: "트랜잭션 풀링",
        title: "가운데에서 서버 연결 나눠 쓰기",
        scene: "bouncer",
        body: [
          "__PgBouncer__는 클라이언트와 PostgreSQL 사이에서 서버 연결을 나눠 주는 풀러입니다. 기본값인 세션 풀링은 클라이언트가 접속해 있는 동안 서버 연결 하나를 내주고, **트랜잭션 풀링**은 트랜잭션 하나 동안만 내줍니다. GitLab은 PgBouncer를 트랜잭션 풀링 모드로 돌리도록 요구하고, Heroku Postgres의 연결 풀링도 이 모드를 씁니다.",
          "클라이언트 200개가 PostgreSQL에 직접 붙자 96개만 연결되고 104개는 거절됐습니다. 같은 200개가 PgBouncer 1.26(pool_mode transaction, default_pool_size 10)을 거치자 모두 연결돼 트랜잭션 2000개를 마쳤고, PostgreSQL 백엔드는 10개를 넘지 않았습니다. 대신 트랜잭션이 서버 연결을 기다려 p50 211ms가 걸렸습니다.",
        ],
        note: {
          kind: "cost",
          text: "서버 연결이 트랜잭션마다 바뀌어 세션 상태가 클라이언트를 따라가지 않습니다. PgBouncer 문서는 트랜잭션 풀링에서 SET/RESET, LISTEN, SQL PREPARE, 세션 advisory lock을 쓸 수 없다고 적습니다. 기록한 실행에서 클라이언트 A가 PgBouncer를 거쳐 SET app.tenant = 'a'를 실행하자, 클라이언트 B가 같은 서버 프로세스에서 그 값을 읽었습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Backend process",
        gloss:
          "The server process PostgreSQL starts for each client connection; the postmaster spawns a new one for every connection request.",
      },
      {
        term: "Connection pool",
        gloss:
          "Keeps opened database connections instead of closing them, and lends them to the next request and takes them back.",
      },
      {
        term: "max_connections",
        gloss:
          "The most concurrent connections PostgreSQL accepts; typically 100 by default, and settable only at server start.",
      },
      {
        term: "Little's law",
        gloss:
          "The average number of items in a system equals the average arrival rate times the average time an item spends in it.",
        slug: "littles-law",
      },
      {
        term: "Transaction pooling",
        gloss:
          "The PgBouncer mode that assigns a server connection to a client only during a transaction; at its end the connection goes back to the pool.",
      },
    ],
    chapters: [
      {
        keyword: "Backend process",
        title: "Open a connection per request",
        scene: "connect",
        body: [
          "The simplest code opens a database connection for every request, sends one query and closes it. In PostgreSQL the postmaster spawns a new **backend process** for every connection request. PostgreSQL 17 stores passwords as SCRAM-SHA-256 by default, with the hash computed over 4096 iterations by default. Logins in the recorded run went through this authentication.",
          "This scene is a local run recorded on one machine: a Node client on the host sent 200 requests one after another to PostgreSQL 17.12 (default settings) in Docker. Opening a connection took a p50 of 2.9 ms and SELECT 1 a p50 of 0.4 ms; the 200 requests took 969 ms.",
        ],
        note: {
          kind: "limit",
          text: "Most of each request goes into opening the connection. What if the next request reused a connection already open?",
        },
      },
      {
        keyword: "Connection pool",
        title: "Borrow a connection and give it back",
        scene: "pool",
        body: [
          "A **connection pool** keeps opened connections and lends them to the next request. The node-postgres docs say the handshake for a new client can take 20 to 30 ms, and pg.Pool's max defaults to 10. A borrowed connection must be given back even when its query failed; otherwise the pool ends up empty.",
          "The same 200 requests through this page's __Pool__ opened one connection and took 91 ms. Through a proxy that raised the round trip to about 3 to 4 ms, opening a connection took a p50 of 16 ms: 4.4 s with a connection per request, 962 ms with the pool.",
          "A run with 50 workers sending 2000 requests at once was recorded too. With a connection per request the backends rose to 33 and it handled 1431 requests per second. The pool (max 10) used 10 backends and handled 20890 per second.",
        ],
        note: {
          kind: "cost",
          text: "Each instance has its own pool. More instances mean more connections for the database to accept. How many can it take?",
        },
      },
      {
        keyword: "max_connections",
        title: "Keep the sum of pools under the server limit",
        scene: "instances",
        body: [
          "PostgreSQL's **max_connections** caps the concurrent connections and is typically 100 by default. It can only be set at server start. Of those, superuser_reserved_connections (default 3) are left for superusers once that few slots remain.",
          "Twelve instances filling pools of 10 needed 120 connections. With the measuring superuser connection in one ordinary slot, 96 opened and the other 24 were refused with SQLSTATE 53300. A superuser could still connect afterwards, into the reserved slots.",
        ],
        note: {
          kind: "limit",
          text: "When instances times pool size exceeds the server limit, connecting itself fails. A smaller pool makes requests wait for a connection instead. How do you size a pool?",
        },
      },
      {
        keyword: "Little's law",
        title: "Size the pool and cap the wait",
        scene: "little",
        body: [
          "**Little's law** says the average number of items in a system equals the average arrival rate times the average time an item spends in it (L = λW). For a pool, the connections in use equal requests per second times how long each holds a connection.",
          "In the recorded run, a pool of max 5 served 20 ms queries (pg_sleep). At 150 per second, 150 × 22.8 ms = 3.4 connections are needed, and the measured mean in use was 3.5. The wait for a connection had a p50 of 0 ms.",
          "In this run, at 220 per second 5.2 were needed, above the limit, and the wait p50 rose to 70 ms. At 300 per second 7.0 were needed, and 220 of 900 requests failed after acquireTimeoutMillis (200 ms). With this value at 0, this page's Pool waits forever. A cap on the wait is a [timeout](timeout); a pool running dry and failing requests is covered in [connection pool exhaustion](connection-pool-exhaustion).",
          "The HikariCP wiki recommends a small pool saturated with threads waiting for connections, and gives ((core_count * 2) + effective_spindle_count) as a starting point.",
        ],
        note: {
          kind: "limit",
          text: "A server connection per client brings the server limit closer with every client. What if a server connection were lent only for a transaction?",
        },
      },
      {
        keyword: "Transaction pooling",
        title: "Share server connections in the middle",
        scene: "bouncer",
        body: [
          "__PgBouncer__ is a pooler between clients and PostgreSQL that shares server connections. Session pooling, the default, assigns a server connection for as long as the client stays connected; **transaction pooling** assigns it only during a transaction. GitLab requires PgBouncer to run in transaction pooling mode, and Heroku Postgres connection pooling uses this mode too.",
          "200 clients connecting to PostgreSQL directly got 96 connections and 104 refusals. The same 200 through PgBouncer 1.26 (pool_mode transaction, default_pool_size 10) all connected and finished 2000 transactions, with no more than 10 PostgreSQL backends. In exchange, transactions waited for a server connection and took a p50 of 211 ms.",
        ],
        note: {
          kind: "cost",
          text: "The server connection changes with each transaction, so session state does not follow the client. The PgBouncer docs list SET/RESET, LISTEN, SQL PREPARE and session-level advisory locks as never working in transaction pooling. In the recorded run, client A ran SET app.tenant = 'a' through PgBouncer and client B read that value on the same server process.",
        },
      },
    ],
  },
};
