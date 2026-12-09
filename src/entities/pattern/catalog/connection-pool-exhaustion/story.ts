import {
  DEFAULT_PARAMS,
  PROTECTED_PARAMS,
  type SimulationParams,
  type Trigger,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/connection-pool-exhaustion.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the trigger fires at 2 s (stage TRIGGER_MS), played up to `runMs` at `speed`. */
export interface PoolRun {
  readonly params: SimulationParams;
  readonly trigger: Trigger;
  readonly runMs: number;
  /** Simulated ms per real ms. */
  readonly speed: number;
  /** The settings the scene names in its corner. */
  readonly setting: string;
  /** The third count under the scene. */
  readonly count: "waiting" | "cancelled" | "reports-waiting" | "leaks";
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: PoolRun;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const run = (
  runMs: number,
  speed: number,
  setting: string,
  count: PoolRun["count"],
  change: Partial<SimulationParams> = {},
  trigger: Trigger = "slow-report",
): PoolRun => ({
  params: { ...DEFAULT_PARAMS, ...change },
  trigger,
  runMs,
  speed,
  setting,
  count,
});

const SCENES = {
  hold: run(9_000, 1.5, "/reports 8s", "waiting"),
  wait: run(15_000, 2, "connectionTimeout 30000", "waiting"),
  timeout: run(12_000, 1.5, "connectionTimeout 1000", "waiting", { connectionTimeout: 1000 }),
  statement: run(12_000, 1.5, "statement_timeout 2000", "cancelled", { statementTimeout: 2000 }),
  split: run(12_000, 1.5, "reports pool 3", "reports-waiting", { reportPoolSize: 3 }),
  leak: run(14_000, 2, "close() missed 1/50", "leaks", PROTECTED_PARAMS, "leak"),
} as const satisfies Record<string, PoolRun>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "커넥션 풀",
        gloss: "DB 커넥션을 미리 열어 두고 요청이 빌려 쓴 뒤 돌려주게 합니다.",
        slug: "connection-pooling",
      },
      {
        term: "리틀의 법칙",
        gloss: "시스템 안의 평균 항목 수는 도착률과 평균 체류 시간의 곱입니다.",
        slug: "littles-law",
      },
      {
        term: "connectionTimeout",
        gloss: "HikariCP에서 커넥션을 기다리는 최대 시간입니다(기본 30000ms).",
      },
      {
        term: "statement_timeout",
        gloss: "PostgreSQL에서 지정 시간보다 오래 걸리는 문장을 중단합니다(기본 0, 꺼짐).",
      },
      {
        term: "벌크헤드",
        gloss: "용도마다 자원을 나눠 느린 작업 하나가 모두를 차지하지 못하게 합니다.",
        slug: "bulkhead",
      },
      {
        term: "leakDetectionThreshold",
        gloss: "커넥션이 이 시간보다 오래 풀 밖에 있으면 누수 가능성 경고를 남깁니다.",
      },
    ],
    chapters: [
      {
        keyword: "커넥션 풀",
        title: "느려진 쿼리가 커넥션을 붙잡기",
        scene: SCENES.hold,
        body: [
          "앱 인스턴스 하나가 HikariCP **커넥션 풀**로 PostgreSQL에 붙습니다. 풀은 기본값인 커넥션 10개(maximumPoolSize)를 두고, 요청은 커넥션을 빌려 쿼리를 실행한 뒤 돌려줍니다. 이 시뮬레이션에서 /orders는 초당 100건에 쿼리 20ms, /reports는 초당 2건에 쿼리 200ms라 커넥션은 평균 2.4개쯤 쓰입니다.",
          "2초에 /reports 쿼리가 8초로 느려집니다. 리포트 하나가 커넥션을 8초씩 쥐므로, 이 시뮬레이션에서 6초에 풀이 가득 차고 7.5초 뒤에는 리포트가 커넥션 10개를 모두 쥡니다.",
        ],
        note: {
          kind: "limit",
          text: "/orders 쿼리는 여전히 20ms인데, 빌릴 커넥션이 없어 줄을 섭니다. 기다리는 시간은 어디로 갈까요?",
        },
      },
      {
        keyword: "리틀의 법칙",
        title: "기다림이 그대로 응답 지연이 되기",
        scene: SCENES.wait,
        body: [
          "**리틀의 법칙**에 따르면 동시에 쓰이는 커넥션은 초당 쿼리 수와 쿼리 시간의 곱입니다. 쿼리가 느려지면 같은 트래픽에도 풀이 모자랍니다. 여기서는 /reports만 해도 초당 2건 × 8초 = 16개가 필요합니다.",
          "HikariCP는 풀이 maximumPoolSize에 이르고 유휴 커넥션이 없으면 getConnection()을 connectionTimeout(기본 30000ms)까지 기다리게 합니다. 기다린 시간은 응답 지연에 더해집니다. DB가 아니라 풀이 바쁜 상태입니다.",
          "인스턴스마다 풀이 따로 있으므로, 인스턴스 수와 maximumPoolSize의 곱이 PostgreSQL max_connections(기본값 보통 100)를 넘으면 연결부터 실패합니다. Buttondown의 2026년 3월 장애에서는 DB가 건강했지만 연결 수 한도에 닿아 새 요청이 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 쿼리가 20ms인 /orders의 평균 지연이 약 4초가 됩니다. 커넥션을 기다리는 요청이 스레드를 쥐면 이 서비스를 부르는 쪽까지 느려지는 [연쇄 장애](cascading-failure)로 번집니다. 그렇다면 기다림에 상한을 두면 어떨까요?",
        },
      },
      {
        keyword: "connectionTimeout",
        title: "커넥션 기다림에 상한 두기",
        scene: SCENES.timeout,
        body: [
          "**connectionTimeout**을 넘긴 요청은 SQLTransientConnectionException으로 실패하고, HikariCP는 메시지에 풀 상태를 적습니다. 쿼리와 커넥션 획득에 상한을 두는 [타임아웃](timeout)입니다. HikariCP는 250ms보다 작은 값을 거부합니다.",
          "이 장면은 connectionTimeout=1000인 실행입니다. 이 시뮬레이션의 마지막 메시지는 'Connection is not available, request timed out after 1000ms (total=10, active=10, idle=0, waiting=100)'입니다. active가 total과 같으면 풀이 바닥난 것입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 /orders는 8초부터 모두 실패하고, 12초까지 401건이 실패합니다. 기다림은 1초로 끝나지만 커넥션은 여전히 느린 리포트가 쥐고 있습니다. 그렇다면 느린 쿼리 자체를 끊으면 어떨까요?",
        },
      },
      {
        keyword: "statement_timeout",
        title: "느린 쿼리를 DB에서 끊기",
        scene: SCENES.statement,
        body: [
          "PostgreSQL **statement_timeout**은 지정 시간보다 오래 걸리는 문장을 중단합니다(기본 0, 꺼짐). HikariCP 7.1.0과 PostgreSQL 17.12에서 관찰한 결과, statement_timeout=1000이면 pg_sleep(3)이 약 1000ms에 SQLSTATE 57014로 취소됐고 기다리던 요청은 약 800ms 뒤 커넥션을 받았습니다.",
          "이 장면은 statement_timeout=2000인 실행입니다. 느린 리포트는 2초에 취소되고 커넥션은 풀로 돌아가, /orders는 20ms를 유지합니다.",
        ],
        note: {
          kind: "cost",
          text: "느려진 /reports는 모두 실패합니다. 이 시뮬레이션에서 12초까지 리포트 16건이 취소됩니다. 리포트도 끝까지 돌리면서 /orders를 지킬 수는 없을까요?",
        },
      },
      {
        keyword: "벌크헤드",
        title: "용도마다 풀 나누기",
        scene: SCENES.split,
        body: [
          "**벌크헤드(bulkhead)**는 용도마다 풀을 나눠, 느린 작업 하나가 모든 커넥션을 차지하지 못하게 합니다. HikariCP 위키도 긴 트랜잭션과 짧은 트랜잭션이 섞인 시스템에는 긴 작업용과 실시간 쿼리용으로 풀을 둘 두라고 권합니다.",
          "이 장면은 /reports에 커넥션 3개짜리 풀을 따로 준 실행입니다. /orders는 20ms를 유지하고, 리포트는 자기 풀에서 줄을 섭니다.",
        ],
        note: {
          kind: "cost",
          text: "이 시뮬레이션에서 12초에 리포트 14건이 기다립니다. 커넥션도 3개 더 열리므로, 모든 인스턴스의 풀 합이 max_connections보다 작은지 다시 봐야 합니다. 그런데 쿼리가 빨라도 커넥션을 돌려주지 않는 코드가 있다면 어떻게 될까요?",
        },
      },
      {
        keyword: "leakDetectionThreshold",
        title: "돌려주지 않는 커넥션 찾기",
        scene: SCENES.leak,
        body: [
          "오류 경로에서 close()를 빠뜨리면 커넥션은 풀로 돌아오지 않습니다. 이 장면은 2초부터 /orders 50건 중 1건이 close()를 건너뛰는 실행이고, 설정 예제의 값(connectionTimeout=1000, leakDetectionThreshold=5000, statement_timeout=2000)을 씁니다.",
          "**leakDetectionThreshold**는 커넥션이 그 시간보다 오래 풀 밖에 있으면 스택 트레이스와 함께 'Connection leak detection triggered' 경고를 남깁니다. 경고만 남길 뿐 커넥션을 회수하지는 않습니다. 실측에서 닫지 않은 커넥션 2개는 pg_stat_activity에서 idle이었고, 그동안 다음 요청은 1000ms 뒤 타임아웃됐습니다.",
          "이 시뮬레이션에서 14초까지 누수 경고 10건이 찍히고, DB에서 실행 중인 쿼리는 0개인데 /orders는 9초부터 모두 실패합니다. statement_timeout과 connectionTimeout은 이 경우를 막지 못합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Connection pool",
        gloss: "Keeps database connections open so requests borrow one and give it back.",
        slug: "connection-pooling",
      },
      {
        term: "Little's law",
        gloss:
          "The average number of items in a system is the arrival rate times the average time each stays.",
        slug: "littles-law",
      },
      {
        term: "connectionTimeout",
        gloss: "How long HikariCP waits for a connection at most (default 30000 ms).",
      },
      {
        term: "statement_timeout",
        gloss: "Aborts a PostgreSQL statement that runs longer than this (default 0, off).",
      },
      {
        term: "Bulkhead",
        gloss: "Splits resources by use, so one slow job can't take them all.",
        slug: "bulkhead",
      },
      {
        term: "leakDetectionThreshold",
        gloss: "Logs a possible leak when a connection stays out of the pool longer than this.",
      },
    ],
    chapters: [
      {
        keyword: "Connection pool",
        title: "A slow query holds on to connections",
        scene: SCENES.hold,
        body: [
          "One app instance reaches PostgreSQL through a HikariCP **connection pool**. The pool keeps the default 10 connections (maximumPoolSize), and a request borrows one, runs its query and gives it back. In this simulation /orders sends 100 a second with 20 ms queries and /reports 2 a second with 200 ms queries, so about 2.4 connections are busy on average.",
          "At 2 s the /reports query slows to 8 s. Each report holds its connection for 8 s, so in this simulation the pool is full at 6 s and reports hold all 10 connections just after 7.5 s.",
        ],
        note: {
          kind: "limit",
          text: "The /orders query is still 20 ms, but there's no connection to borrow, so /orders requests line up. Where does that wait go?",
        },
      },
      {
        keyword: "Little's law",
        title: "The wait becomes the latency",
        scene: SCENES.wait,
        body: [
          "By **Little's law**, the connections in use at once are the queries per second times the query time. When queries slow down, the same traffic needs more connections than the pool has. Here /reports alone need 2 a second × 8 s = 16.",
          "Once the pool reaches maximumPoolSize with no idle connection, HikariCP makes getConnection() wait up to connectionTimeout (30000 ms by default). The wait adds to the response time. The pool is busy, not the database.",
          "Each instance has its own pool, so when the number of instances times maximumPoolSize exceeds PostgreSQL's max_connections (typically 100 by default), connecting fails first. In Buttondown's March 2026 incident the database was healthy but hit its connection limit, and new requests failed.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation /orders, whose query takes 20 ms, averages about 4 s. When requests waiting for a connection hold threads, callers of this service slow down too, and it becomes a [cascading failure](cascading-failure). So what if the wait had a limit?",
        },
      },
      {
        keyword: "connectionTimeout",
        title: "Cap the wait for a connection",
        scene: SCENES.timeout,
        body: [
          "A request past **connectionTimeout** fails with SQLTransientConnectionException, and HikariCP writes the pool state into the message. It is a [timeout](timeout) on acquiring a connection. HikariCP rejects values below 250 ms.",
          "This scene runs with connectionTimeout=1000. The last message in this simulation is 'Connection is not available, request timed out after 1000ms (total=10, active=10, idle=0, waiting=100)'. When active equals total, the pool is exhausted.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation every /orders request fails from 8 s on, 401 by 12 s. The wait ends after 1 s, but the slow reports still hold the connections. So what if we cut the slow query itself?",
        },
      },
      {
        keyword: "statement_timeout",
        title: "Cut the slow query in the database",
        scene: SCENES.statement,
        body: [
          "PostgreSQL's **statement_timeout** aborts any statement that takes longer than the given time (default 0, off). Observed on HikariCP 7.1.0 and PostgreSQL 17.12: with statement_timeout=1000, pg_sleep(3) was cancelled with SQLSTATE 57014 at about 1000 ms, and the waiting request got the connection about 800 ms later.",
          "This scene runs with statement_timeout=2000. Slow reports are cancelled at 2 s and their connections go back to the pool, so /orders stays at 20 ms.",
        ],
        note: {
          kind: "cost",
          text: "Every slowed /reports request fails. In this simulation 16 reports are cancelled by 12 s. Could reports run to the end and /orders still stay safe?",
        },
      },
      {
        keyword: "Bulkhead",
        title: "A pool per kind of work",
        scene: SCENES.split,
        body: [
          "A **bulkhead** splits the pool by use, so one slow job can't take every connection. The HikariCP wiki also recommends two pools, one for long-running work and one for real-time queries, in a system that mixes long and short transactions.",
          "This scene gives /reports a separate pool of 3 connections. /orders stays at 20 ms, and reports line up in their own pool.",
        ],
        note: {
          kind: "cost",
          text: "In this simulation 14 reports are waiting at 12 s. Three more connections are open, so check again that all instances' pools together stay under max_connections. But what if some code never gives a connection back, however fast its queries are?",
        },
      },
      {
        keyword: "leakDetectionThreshold",
        title: "Find connections that never come back",
        scene: SCENES.leak,
        body: [
          "If an error path skips close(), the connection never goes back to the pool. In this scene one in 50 /orders requests skips close() from 2 s on, with the config example's values (connectionTimeout=1000, leakDetectionThreshold=5000, statement_timeout=2000).",
          "**leakDetectionThreshold** logs a 'Connection leak detection triggered' warning with a stack trace when a connection stays out of the pool longer than that. It only logs; it doesn't take the connection back. In the recorded run, two unclosed connections showed as idle in pg_stat_activity while the next request timed out after 1000 ms.",
          "In this simulation 10 leak warnings are logged by 14 s, and the database runs no queries, yet every /orders request fails from 9 s on. statement_timeout and connectionTimeout don't prevent this.",
        ],
      },
    ],
  },
};
