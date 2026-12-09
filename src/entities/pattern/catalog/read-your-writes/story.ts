import type { SceneCase } from "@/entities/pattern/catalog/read-your-writes/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/read-your-writes.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/read-your-writes에서 PostgreSQL 17.12로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded case the chapter's animation replays. */
  readonly scene: SceneCase;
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
        term: "자기 쓰기 읽기",
        gloss: "한 사용자가 쓴 값을 그 사용자의 뒤이은 읽기가 반드시 본다는 보장입니다.",
      },
      {
        term: "세션 보장",
        gloss:
          "Terry와 동료들이 1994년에 제안한 네 가지 보장입니다. 한 세션의 읽기와 쓰기가 그 세션이 한 일과 어긋나지 않게 합니다.",
      },
      {
        term: "단조 읽기",
        gloss: "한 번 본 값보다 오래된 값을 다시 보지 않는다는 보장입니다.",
        slug: "monotonic-reads",
      },
      {
        term: "복제 지연",
        gloss: "프라이머리에 커밋된 변경이 복제본에서 보이기까지 걸리는 시간입니다.",
        slug: "replication-lag",
      },
      {
        term: "시간 창",
        gloss: "쓴 뒤 정한 시간 동안 그 사용자의 읽기를 프라이머리로 보내는 방식입니다.",
      },
      {
        term: "LSN",
        gloss:
          "PostgreSQL WAL 안의 위치입니다. 16/B374D848처럼 16진수 두 개로 표시하고 크기를 비교할 수 있습니다.",
      },
    ],
    chapters: [
      {
        keyword: "자기 쓰기 읽기",
        title: "한 서버에서 쓰고 읽기",
        scene: "primary",
        body: [
          "**자기 쓰기 읽기**는 한 사용자가 쓴 값을 그 사용자의 뒤이은 읽기가 본다는 보장입니다. 다른 사용자의 읽기에는 적용하지 않습니다. Terry와 동료들은 1994년 Bayou 논문에서 이를 네 가지 **세션 보장** 중 하나로 제안했고, 나머지는 **단조 읽기**, Writes Follow Reads, Monotonic Writes입니다.",
          "읽기와 쓰기가 한 서버로 가면 따로 할 일이 없습니다. 이 장면은 PostgreSQL 17.12 프라이머리에 v1을 쓰고 같은 프라이머리에서 읽은 기록입니다. 커밋이 돌아온 직후의 읽기가 v1을 돌려줬습니다.",
        ],
        note: {
          kind: "limit",
          text: "읽기를 복제본으로 나누면 사정이 달라집니다. PostgreSQL 스트리밍 복제는 기본이 비동기라, 프라이머리 커밋과 복제본에서 보이는 시점 사이에 짧은 지연이 있습니다. 그렇다면 쓴 직후 복제본에서 읽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "복제 지연",
        title: "복제본에서 읽다 놓치는 자기 쓰기",
        scene: "replica",
        body: [
          "이 장면의 복제본 r2는 recovery_min_apply_delay를 1500ms로 둬 커밋을 1.5초 늦게 재생합니다. **복제 지연**을 일부러 만든 설정입니다. 기록에서 커밋 직후와 0.3초 간격의 읽기 다섯 번이 v0을 돌려줬고, 1.5초 뒤의 읽기에서야 v1이 보였습니다.",
          "지연을 넣지 않은 복제본 r1에서도 같은 일이 생겼습니다. 5000행을 넣는 트랜잭션을 커밋한 직후 r1에서 읽기를 100번 했고, 99번이 옛 값이었습니다. 새 값이 보이기까지 중앙값 1.9ms, 최대 19.2ms가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "사용자에게는 방금 저장한 값이 사라진 것으로 보입니다. Terry와 동료들은 비밀번호를 바꾼 사용자가 새 비밀번호를 거절당하던 Grapevine 사례를 듭니다. 그렇다면 쓴 직후 잠시만 그 사용자의 읽기를 프라이머리로 보내면 어떨까요?",
        },
      },
      {
        keyword: "시간 창",
        title: "쓴 뒤 정한 시간 동안 프라이머리에서 읽기",
        scene: "window",
        body: [
          "Rails는 이 방식을 기본 제공합니다. 쓰기 뒤 database_selector의 delay(기본 2초) 안에 들어온 GET, HEAD 요청을 프라이머리로 보냅니다. GitLab은 쓰기 뒤 최대 30초 동안 그 사용자의 읽기를 프라이머리로 보내고, 복제본이 따라오면 더 일찍 복제본으로 돌아갑니다.",
          "이 장면은 **시간 창**을 1초로 둔 기록입니다. 0.1초와 0.6초의 읽기는 프라이머리에서 v1을 읽었습니다. 창이 끝난 뒤 1.1초의 읽기는 r2로 가서 v0을 읽었습니다.",
        ],
        note: {
          kind: "limit",
          text: "시간 창은 지연을 미리 짐작한 값이라, 지연이 창보다 길면 놓칩니다. 그렇다면 복제본이 내 쓰기까지 재생했는지 직접 확인하면 어떨까요?",
        },
      },
      {
        keyword: "LSN",
        title: "쓰기의 WAL 위치까지 기다렸다 읽기",
        scene: "lsn-wait",
        body: [
          "커밋 직후 같은 연결에서 pg_current_wal_lsn()으로 프라이머리의 WAL 위치(**LSN**)를 받아 사용자 세션에 둡니다. 읽기 전에는 복제본의 pg_last_wal_replay_lsn()이 그 위치 이상인지 확인합니다. GitLab의 부하 분산 코드도 프라이머리의 pg_current_wal_insert_lsn()과 복제본의 pg_last_wal_replay_lsn()을 비교합니다.",
          "이 장면은 이 항목의 TypeScript 예제를 그대로 실행한 기록입니다. 50ms 간격으로 30번 확인하며 1533ms를 기다린 뒤 r2에서 v1을 읽었습니다.",
        ],
        note: {
          kind: "cost",
          text: "읽기가 복제 지연만큼 기다립니다. 지연이 길어지면 사용자도 그만큼 기다립니다. 그렇다면 기다리는 시간에 한도를 두면 어떨까요?",
        },
      },
      {
        keyword: "프라이머리 폴백",
        title: "한도를 넘기면 프라이머리에서 읽기",
        scene: "lsn-fallback",
        body: [
          "확인은 정한 시간까지만 하고, 넘기면 프라이머리에서 읽습니다. 이 장면은 한도를 300ms로 둔 기록입니다. 6번 확인한 뒤 266ms에 포기했고, 275ms에 프라이머리에서 v1을 읽었습니다. GitLab 문서도 쓸 수 있는 복제본이 없으면 프라이머리에서 읽는다고 설명합니다.",
          "Azure Cosmos DB의 세션 일관성도 같은 구조입니다. 쓰기마다 받은 세션 토큰을 읽기에 보내고, 복제본이 그 토큰만큼 최신이 아니면 다른 복제본이나 리전에 다시 묻습니다.",
        ],
        note: {
          kind: "cost",
          text: "토큰은 그 세션에만 있습니다. Cosmos DB 문서는 토큰이 없는 클라이언트의 읽기가 [최종 일관성](eventual-consistency)처럼 동작한다고 설명합니다. 다른 기기에서 읽어도 보여야 하면 토큰을 기기가 아니라 사용자 단위로 서버에 두거나 프라이머리에서 읽어야 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Read your writes",
        gloss: "Once a user writes a value, that user's later reads observe it.",
      },
      {
        term: "Session guarantees",
        gloss:
          "Four guarantees Terry and colleagues proposed in 1994. They keep a session's reads and writes consistent with what that session did.",
      },
      {
        term: "Monotonic reads",
        gloss: "A reader never sees an older value than one it already saw.",
        slug: "monotonic-reads",
      },
      {
        term: "Replication lag",
        gloss:
          "The time between a commit on the primary and the change becoming visible on a replica.",
        slug: "replication-lag",
      },
      {
        term: "Time window",
        gloss: "For a set time after a user's write, that user's reads go to the primary.",
      },
      {
        term: "LSN",
        gloss:
          "A position in the PostgreSQL WAL. It prints as two hexadecimal numbers, like 16/B374D848, and positions compare.",
      },
    ],
    chapters: [
      {
        keyword: "Read your writes",
        title: "Write and read on one server",
        scene: "primary",
        body: [
          "**Read your writes** means that once a user writes a value, that user's later reads observe it. It does not apply to other users' reads. Terry and colleagues proposed it in the 1994 Bayou paper as one of four **session guarantees**; the others are **monotonic reads**, Writes Follow Reads and Monotonic Writes.",
          "When reads and writes go to one server, there is nothing extra to do. This scene records writing v1 on a PostgreSQL 17.12 primary and reading it on the same primary. The read right after the commit returned v1.",
        ],
        note: {
          kind: "limit",
          text: "Spreading reads over replicas changes that. PostgreSQL streaming replication is asynchronous by default, so there is a small delay between the commit on the primary and the change becoming visible on a standby. So what happens when the user reads a replica right after writing?",
        },
      },
      {
        keyword: "Replication lag",
        title: "Missing your own write on a replica",
        scene: "replica",
        body: [
          "Replica r2 in this scene runs with recovery_min_apply_delay = 1500ms, so it replays each commit 1.5 s late. The setting stands in for **replication lag**. In the recording, the read right after the commit and the four after it, 0.3 s apart, returned v0; only the read 1.5 s later saw v1.",
          "Replica r1, with no delay added, did the same. After each of 100 commits that also inserted 5,000 rows, a read on r1 right away returned the old value 99 times. The new value took a median of 1.9 ms and at most 19.2 ms to show up.",
        ],
        note: {
          kind: "limit",
          text: "To the user, what they just saved is gone. Terry and colleagues cite Grapevine users who changed their password and then had the new one rejected. So what if the user's reads went to the primary for a short while after a write?",
        },
      },
      {
        keyword: "Time window",
        title: "Read on the primary for a while after writing",
        scene: "window",
        body: [
          "Rails ships this: after a write, GET and HEAD requests within the database_selector delay (2 seconds by default) go to the primary. GitLab sends a user's reads to the primary for up to 30 seconds after a write and goes back to replicas sooner once they have caught up.",
          "This scene records a **time window** of 1 s. The reads at 0.1 s and 0.6 s read v1 on the primary. The read at 1.1 s, after the window, went to r2 and read v0.",
        ],
        note: {
          kind: "limit",
          text: "The window is a guess at the lag, so a lag longer than the window gets through. So what if the user asked the replica whether it has replayed the write?",
        },
      },
      {
        keyword: "LSN",
        title: "Wait for the write's WAL position, then read",
        scene: "lsn-wait",
        body: [
          "Right after the commit, on the same connection, get the primary's WAL position (**LSN**) with pg_current_wal_lsn() and keep it in the user's session. Before a read, check that the replica's pg_last_wal_replay_lsn() is at or past it. GitLab's load balancing code compares the primary's pg_current_wal_insert_lsn() with a replica's pg_last_wal_replay_lsn() the same way.",
          "This scene records the entry's TypeScript example running as is. It checked 30 times, 50 ms apart, waited 1,533 ms and then read v1 on r2.",
        ],
        note: {
          kind: "cost",
          text: "The read waits as long as the lag, and the user waits with it. So what if the wait had a limit?",
        },
      },
      {
        keyword: "Primary fallback",
        title: "Past the limit, read on the primary",
        scene: "lsn-fallback",
        body: [
          "Check only up to a set time, then read on the primary. This scene records a 300 ms limit. After 6 checks the router gave up at 266 ms, and the read returned v1 from the primary at 275 ms. GitLab's docs also say reads fall back to the primary when no secondaries are available.",
          "Azure Cosmos DB's session consistency works the same way. The client sends the session token it got from its writes with each read, and if the replica doesn't have data for that token, it retries another replica or region.",
        ],
        note: {
          kind: "cost",
          text: "The token lives in that session only. The Cosmos DB docs say a client without a token reads as with [eventual consistency](eventual-consistency). If another device must see the write too, keep the token per user on the server, not per device, or read on the primary.",
        },
      },
    ],
  },
};
