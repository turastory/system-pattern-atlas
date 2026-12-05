import type { SceneId } from "@/entities/pattern/catalog/write-behind/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/write-behind.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/write-behind에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (postgres:17.12, redis:7.4의 Redis 7.4.12).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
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
        term: "라이트 스루",
        gloss: "DB에 쓸 때마다 같은 요청 안에서 캐시도 갱신하는 쓰기 방식입니다.",
        slug: "write-through",
      },
      {
        term: "라이트 비하인드",
        gloss: "쓰기를 캐시에 먼저 하고 응답한 뒤, DB에는 나중에 모아 반영하는 쓰기 방식입니다.",
      },
      {
        term: "쓰기 병합",
        gloss: "플러시 전에 같은 키를 여러 번 바꾸면 마지막 값만 DB에 한 번 쓰는 일입니다.",
      },
      {
        term: "확인 후 유실",
        gloss: "클라이언트에 성공을 응답했지만 DB에 닿기 전에 사라진 쓰기입니다.",
      },
      {
        term: "컨슈머 그룹",
        gloss:
          "Redis 스트림 항목을 읽은 컨슈머가 XACK할 때까지 보류 목록에 두는 읽기 방식입니다. 죽었다 돌아온 컨슈머는 보류 항목을 다시 읽습니다.",
      },
    ],
    chapters: [
      {
        keyword: "라이트 스루",
        title: "쓰기마다 DB 기다리기",
        scene: "through",
        body: [
          "가장 단순한 방법은 **라이트 스루**입니다. 쓰기 요청 안에서 DB에 쓰고 캐시도 갱신한 뒤 응답합니다. Coherence 문서는 이 방식이 데이터 소스에 쓰는 지연을 그대로 겪어 쓰기 성능을 높이지 못한다고 설명합니다.",
          "이 장면은 한 머신의 Docker에서 PostgreSQL 17.12와 Redis 7.4.12로 기록한 로컬 실행입니다. 앱이 키 10개에 10ms 간격으로 200번 썼고, 쓰기마다 PostgreSQL에 한 행을 upsert한 뒤 SET했습니다. 쓰기 지연 중앙값은 5.10ms였고, PostgreSQL은 200개 문장으로 200행을 썼습니다. 이 글의 수치는 모두 한 번의 실행에서 나온 값이고, 다시 실행하면 달라질 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 키를 여러 번 바꿔도 DB 쓰기는 매번 일어나고, 응답은 매번 DB를 기다립니다. DB 반영을 쓰기 요청 밖으로 미루면 어떨까요?",
        },
      },
      {
        keyword: "라이트 비하인드",
        title: "캐시에 쓰고 DB에는 모아 반영하기",
        scene: "buffer",
        body: [
          "**라이트 비하인드**는 캐시에 쓰고 바로 응답한 뒤, DB에는 나중에 반영합니다. Coherence는 바뀐 항목을 라이트 비하인드 큐에 넣고, 정한 지연이 지나면 그 항목의 최신 상태를 데이터 소스에 씁니다. 큐에 이미 있는 항목은 새로 더하지 않고 바꿉니다. 이것이 **쓰기 병합**입니다. 여러 항목을 한 DB 트랜잭션으로 묶는 일은 Coherence 문서에서 쓰기 결합(write-combining)이라고 부릅니다.",
          "같은 쓰기를 __WriteBehindBuffer__로 했습니다. 앱 메모리의 맵에 키마다 최신 값을 두고, 500ms마다 한 문장으로 PostgreSQL에 썼습니다. 쓰기 지연 중앙값은 1.86ms였고, 200번의 쓰기가 7개 문장, 66행 쓰기로 줄었습니다.",
          "그 대신 DB가 캐시보다 늦습니다. 응답 직후 PostgreSQL을 읽으면 200번 모두 이전 값이었고, 응답부터 커밋까지 중앙값 266ms, 최대 507ms가 걸렸습니다. Coherence 문서도 데이터 소스가 캐시보다 라이트 비하인드 지연 이상 뒤처지지 않는다고 설명합니다. DB를 직접 읽는 쪽에서 보면 [최종 일관성](eventual-consistency)입니다.",
        ],
        note: {
          kind: "cost",
          text: "응답한 쓰기가 한동안 앱 메모리에만 있습니다. 플러시 전에 프로세스가 죽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "확인 후 유실",
        title: "플러시 전에 죽은 프로세스",
        scene: "kill",
        body: [
          "Coherence 문서는 라이트 비하인드가 큐를 디스크에 쓸 때까지 캐시를 기록 시스템(system of record)으로 만든다고 설명합니다. 그래서 업무 규칙이 디스크가 아닌 클러스터 메모리의 내구성을 허용해야 합니다.",
          "이 장면은 같은 조건에서 첫 응답 1250ms 뒤 앱을 SIGKILL로 죽인 기록입니다. 앱은 77번 응답했고 PostgreSQL에는 v63까지 반영됐습니다. 응답했지만 DB에 닿지 못한 14개가 **확인 후 유실**입니다. Redis에는 키 10개 모두 PostgreSQL보다 새 값이 남았지만, 어느 키를 DB에 써야 하는지 아는 맵은 프로세스와 함께 사라졌습니다.",
          "이 구현에서는 마지막 플러시 뒤에 응답한 쓰기를 잃습니다. 장애 때 잃어도 되는 범위를 정하는 기준은 [RPO](rto-rpo)입니다.",
        ],
        note: {
          kind: "limit",
          text: "대기 중인 쓰기가 프로세스 메모리에만 있으면 프로세스와 함께 사라집니다. 큐를 프로세스 밖, 캐시와 같은 곳에 두면 어떨까요?",
        },
      },
      {
        keyword: "컨슈머 그룹",
        title: "큐를 Redis 스트림에 두기",
        scene: "stream",
        body: [
          "캐시 쓰기와 큐 항목을 Redis의 한 트랜잭션으로 남깁니다. Redis 문서에 따르면 MULTI와 EXEC 사이의 명령은 다른 클라이언트 요청이 끼어들지 않고 차례로 실행되고, EXEC를 보내야 모두 실행됩니다. 플러셔는 **컨슈머 그룹**으로 스트림을 읽고(XREADGROUP), DB 커밋 뒤에 XACK합니다. 읽고 XACK하지 않은 항목은 보류 목록(PEL)에 남고, 죽었다 돌아온 컨슈머는 ID 0으로 그 항목을 다시 읽습니다. 상태와 보낼 항목을 함께 남기는 생각은 [트랜잭셔널 아웃박스](transactional-outbox)와 같습니다.",
          "같은 조건에서 첫 응답 1250ms 뒤 앱을 죽이고 500ms 뒤 다시 띄웠습니다. 죽은 시점에 스트림에는 아직 아무도 읽지 않은 항목 14개가 있었고, 보류 항목은 0개였습니다. 재시작한 앱의 플러시는 이 14개를 새 항목으로 읽어 반영했고, PEL에서 다시 읽는 경로는 이 실행에서 쓰이지 않았습니다. 응답한 200번 중 잃은 쓰기는 0이었습니다. 응답부터 커밋까지 최대 1391ms였습니다. 죽기 전에 응답한 쓰기가 재시작 뒤 첫 플러시까지 기다렸기 때문입니다.",
          "200번의 쓰기에 큐 항목은 201개였습니다. 기록된 응답은 77번이고 재시작한 앱은 v78부터 다시 썼으므로, 늘어난 1개는 죽기 직전 Redis에 들어갔지만 응답이 기록되지 않은 v78로 추정합니다. 스트림의 항목 내용은 따로 확인하지 않았습니다. 같은 쓰기가 두 번 올 수 있으므로([전달 보장 수준](delivery-semantics)), upsert는 버전이 더 클 때만 행을 바꿉니다.",
        ],
        note: {
          kind: "cost",
          text: "큐가 Redis에 있으므로 Redis의 내구성에 기댑니다. Redis 문서는 appendfsync everysec이면 장애 때 1초 분량의 쓰기를 잃을 수 있다고 설명합니다. 이 실행은 앱 프로세스만 죽였고 Redis는 계속 떠 있었습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Write-through",
        gloss: "Every database write also updates the cache, within the same request.",
        slug: "write-through",
      },
      {
        term: "Write-behind",
        gloss:
          "Writes go to the cache first and are acknowledged; the database gets them later, in batches.",
      },
      {
        term: "Write coalescing",
        gloss:
          "When a key changes several times before a flush, only its last value is written to the database, once.",
      },
      {
        term: "Acknowledged but lost",
        gloss:
          "A write the client was told succeeded that vanished before it reached the database.",
      },
      {
        term: "Consumer group",
        gloss:
          "A way of reading a Redis stream that keeps each entry in a pending list until the consumer runs XACK. A consumer that comes back reads its pending entries again.",
      },
    ],
    chapters: [
      {
        keyword: "Write-through",
        title: "Wait for the database on every write",
        scene: "through",
        body: [
          "The simplest way is **write-through**: inside the write request, write the database, update the cache, then reply. The Coherence docs say this keeps the latency of the write to the data source and does not improve write performance.",
          "This scene is a local run recorded on one machine with PostgreSQL 17.12 and Redis 7.4.12 in Docker. The app wrote 200 times over 10 keys, 10 ms apart, upserting one row in PostgreSQL and then running SET for each write. The median write latency was 5.10 ms, and PostgreSQL wrote 200 rows in 200 statements. Every number on this page comes from one run and can differ on another.",
        ],
        note: {
          kind: "limit",
          text: "A key changed many times is written to the database every time, and every reply waits for the database. What if the database write moved out of the write request?",
        },
      },
      {
        keyword: "Write-behind",
        title: "Write the cache, batch the database",
        scene: "buffer",
        body: [
          "**Write-behind** writes the cache, replies at once, and updates the database later. Coherence puts a modified entry on a write-behind queue and, after the configured delay, stores the latest state of that entry in the data source. An entry already on the queue is replaced rather than added. That is **write coalescing**. Combining several entries into one database transaction is what the Coherence docs call write-combining.",
          "The same writes went through __WriteBehindBuffer__: a map in the app's memory holds the latest value per key, and every 500 ms one statement writes it to PostgreSQL. The median write latency was 1.86 ms, and the 200 writes became 7 statements writing 66 rows.",
          "In exchange the database lags the cache. Reading PostgreSQL right after each reply returned the previous value all 200 times, and a write took a median 266 ms and at most 507 ms from its reply to its commit. The Coherence docs likewise say the data source never lags the cache by more than the write-behind delay. Seen from a reader of the database, this is [eventual consistency](eventual-consistency).",
        ],
        note: {
          kind: "cost",
          text: "Acknowledged writes live only in the app's memory for a while. What happens if the process dies before a flush?",
        },
      },
      {
        keyword: "Acknowledged but lost",
        title: "The process dies before the flush",
        scene: "kill",
        body: [
          "The Coherence docs say write-behind makes the cache the system of record until the write-behind queue has been written to disk. Business rules must therefore allow cluster-durable rather than disk-durable storage.",
          "This scene is the same setup with the app killed with SIGKILL 1250 ms after its first reply. The app had replied 77 times, and PostgreSQL held up to v63. The 14 writes that were acknowledged but never reached the database are **acknowledged but lost**. Redis still held newer values than PostgreSQL for all 10 keys, but the map that knew which keys to write died with the process.",
          "In this implementation, the writes acknowledged after the last flush are lost. How much loss a failure may cause is set by the [RPO](rto-rpo).",
        ],
        note: {
          kind: "limit",
          text: "Queued writes that live only in process memory die with the process. What if the queue lived outside the process, next to the cache?",
        },
      },
      {
        keyword: "Consumer group",
        title: "Keep the queue in a Redis stream",
        scene: "stream",
        body: [
          "The cache write and the queue entry go into one Redis transaction. The Redis docs say the commands between MULTI and EXEC run one after another with no other client's request in the middle, and they run only once EXEC is sent. The flusher reads the stream through a **consumer group** (XREADGROUP) and runs XACK after the database commit. Entries read but not acknowledged stay in the pending entries list (PEL), and a consumer that comes back reads them again with ID 0. Recording the state and what to send together is the idea of the [transactional outbox](transactional-outbox).",
          "Under the same conditions the app was killed 1250 ms after its first reply and started again 500 ms later. When it died the stream held 14 entries no one had read yet, and 0 pending entries. The restarted app's flush read the 14 as new entries and wrote them; this run did not exercise reading again from the PEL. Of the 200 acknowledged writes, 0 were lost. The longest time from reply to commit was 1391 ms. Writes acknowledged before the kill waited for the first flush after the restart.",
          "The 200 writes made 201 queue entries. The run recorded 77 replies and the restarted app wrote again from v78, so the extra entry is inferred to be v78, which reached Redis right before the kill without a recorded reply. The stream entries themselves were not inspected. Because the same write can arrive twice ([delivery semantics](delivery-semantics)), the upsert changes a row only when the version is higher.",
        ],
        note: {
          kind: "cost",
          text: "With the queue in Redis, the writes depend on Redis durability. The Redis docs say that with appendfsync everysec you may lose 1 second of data in a disaster. This run killed only the app process; Redis stayed up.",
        },
      },
    ],
  },
};
