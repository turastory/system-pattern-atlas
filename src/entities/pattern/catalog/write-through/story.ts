import type { SceneId } from "@/entities/pattern/catalog/write-through/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/write-through.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/write-through에서 한 머신의 Docker로 기록한 로컬 실행입니다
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
        term: "오래된 값",
        gloss: "DB는 바뀌었는데 캐시가 바뀌기 전 값을 그대로 돌려주는 상태입니다.",
      },
      {
        term: "라이트 스루",
        gloss: "DB에 쓸 때마다 같은 요청 안에서 캐시도 갱신하는 쓰기 방식입니다.",
      },
      {
        term: "라이트 비하인드",
        gloss: "쓰기를 캐시에 먼저 하고 응답한 뒤, DB에는 나중에 모아 반영하는 쓰기 방식입니다.",
        slug: "write-behind",
      },
      {
        term: "부분 실패",
        gloss: "DB 커밋은 됐는데 캐시 쓰기만 실패해 두 곳의 값이 갈린 상태입니다.",
      },
      {
        term: "무효화",
        gloss: "캐시의 키를 지워 다음 읽기가 DB에서 값을 가져오게 하는 일입니다.",
      },
      {
        term: "TTL",
        gloss: "캐시 값이 저절로 만료되기까지의 시간입니다. 만료된 키는 없는 키처럼 다룹니다.",
      },
    ],
    chapters: [
      {
        keyword: "오래된 값",
        title: "DB에만 쓰고 캐시는 두기",
        scene: "dbOnly",
        body: [
          "캐시는 DB에서 읽은 값을 복사해 둡니다. AWS ElastiCache 문서는 캐시 미스 때만 캐시에 쓰면 DB가 바뀌어도 캐시는 그대로라서 **오래된 값**이 남을 수 있다고 설명합니다.",
          "이 장면은 한 머신의 Docker에서 PostgreSQL 17.12와 Redis 7.4.12로 기록한 로컬 실행입니다. 키 10개를 v0으로 채운 뒤 앱이 10ms 간격으로 100번 PostgreSQL만 갱신하고, 쓸 때마다 앱의 읽기 경로로 같은 키를 읽었습니다. 읽기 100번이 모두 캐시의 옛 값을 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "캐시는 DB가 바뀐 것을 모릅니다. 그렇다면 DB에 쓸 때 캐시도 같이 쓰면 어떨까요? 이 방식이 **라이트 스루**입니다.",
        },
      },
      {
        keyword: "라이트 스루",
        title: "DB에 쓴 뒤 캐시도 쓰기",
        scene: "sync",
        body: [
          "라이트 스루는 DB에 쓸 때마다 같은 요청 안에서 캐시도 갱신합니다. AWS 문서는 이렇게 하면 캐시 값이 오래되지 않는다고 설명합니다. 순서는 DB가 먼저입니다. DAX는 DynamoDB가 쓰기 성공을 알린 뒤에야 항목을 캐시에 쓰고, DynamoDB 쓰기가 실패하면 캐시에 넣지 않습니다.",
          "같은 조건에서 __writeThrough__로 100번 썼습니다. 쓴 직후 읽기 100번이 모두 새 값을 받았습니다. 쓰기 지연 중앙값은 PostgreSQL만 쓸 때 3.35ms, 라이트 스루일 때 4.87ms였습니다.",
          "쓰기 지연을 줄이려면 DB 반영을 요청 밖으로 미루는 **라이트 비하인드**가 있습니다. 그 대신 반영 전에 프로세스가 죽으면 확인한 쓰기를 잃을 수 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기마다 DB와 캐시 두 곳을 거칩니다. 두 번 쓰는 사이에 캐시 쓰기만 실패하면 어떻게 될까요?",
        },
      },
      {
        keyword: "부분 실패",
        title: "캐시 쓰기만 실패할 때",
        scene: "oomKeep",
        body: [
          "DB 커밋 뒤 캐시 쓰기가 실패하면 DB에는 새 값이, 캐시에는 옛 값이 남습니다. 이 **부분 실패**는 두 저장소에 따로 쓰는 [이중 쓰기](dual-write)의 문제입니다.",
          "이 장면에서는 61번째 쓰기 직전에 Redis에 CONFIG SET maxmemory 1을 걸었습니다. [maxmemory-policy](cache-eviction)는 redis.conf의 기본값인 __noeviction__ 그대로였습니다. Redis 문서에 따르면 이 정책은 메모리 한도를 넘으면 새 데이터를 넣는 명령에 오류를 돌려주고, 읽기는 그대로 처리합니다. 이후 SET은 모두 실패했고 앱은 옛 값을 그대로 두었습니다. 남은 40번의 읽기가 옛 값을 받았고, 쓰기가 끝난 뒤 키 10개 모두 PostgreSQL과 달랐습니다. 1500ms 뒤에도 10개 그대로였습니다.",
        ],
        note: {
          kind: "limit",
          text: "만료가 없는 캐시 값은 다음 쓰기가 성공할 때까지 틀린 채로 남습니다. 실패한 키를 캐시에서 지우면 어떨까요?",
        },
      },
      {
        keyword: "무효화",
        title: "실패한 키 지우기",
        scene: "oomDelete",
        body: [
          "캐시 쓰기가 실패하면 그 키를 지우는 **무효화**로 대응합니다. 다음 읽기는 캐시에서 값을 찾지 못하고 DB에서 읽습니다.",
          "같은 실행에서 실패 처리만 키 삭제(onCacheFailure delete)로 바꿨습니다. 실패한 40번 모두 DEL이 성공했고, 읽기 100번이 모두 새 값을 받았습니다. 지운 키는 읽을 때 다시 채우는 SET도 실패해, 그 뒤 읽기마다 PostgreSQL로 갔습니다.",
        ],
        note: {
          kind: "limit",
          text: "Redis에 아예 닿지 않으면 DEL도 실패합니다. 다른 경로가 캐시를 거치지 않고 DB를 바꿀 때도 캐시는 모릅니다. 이럴 때 옛 값이 남는 시간에 상한을 둘 수 있을까요?",
        },
      },
      {
        keyword: "TTL",
        title: "TTL로 옛 값이 남는 시간 묶기",
        scene: "bypassTtl",
        body: [
          "캐시 값마다 **TTL**을 붙이면 옛 값도 만료 시각까지만 남습니다. AWS 문서는 라이트 스루에 TTL을 더해 읽히지 않는 값이 캐시를 채우는 문제를 줄이라고 권합니다. 같은 문서는 TTL이 옛 값을 막지는 못하고, 너무 오래된 값을 막는 대신 가끔 DB에서 다시 읽게 한다고 적습니다.",
          "이 장면은 TTL 1000ms로 100번 쓴 뒤, 다른 쓰기가 PostgreSQL의 10행을 직접 바꾼 기록입니다. 앱은 50ms마다 키 10개를 읽었고, 1035ms 안에 키 10개 모두 새 값을 읽었습니다. DAX 문서도 DynamoDB를 직접 바꾼 쓰기는 DAX 항목의 TTL이 끝날 때까지 보이지 않는다고 설명합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Stale data",
        gloss:
          "The cache still returns the value from before a change, after the database has changed.",
      },
      {
        term: "Write-through",
        gloss: "Every database write also updates the cache, within the same request.",
      },
      {
        term: "Write-behind",
        gloss:
          "Writes go to the cache first and are acknowledged; the database gets them later, in batches.",
        slug: "write-behind",
      },
      {
        term: "Partial failure",
        gloss:
          "The database commit succeeded but the cache write failed, so the two hold different values.",
      },
      {
        term: "Invalidation",
        gloss: "Deleting a cache key so that the next read fetches the value from the database.",
      },
      {
        term: "TTL",
        gloss:
          "How long a cached value lives before it expires by itself. An expired key reads as missing.",
      },
    ],
    chapters: [
      {
        keyword: "Stale data",
        title: "Write the database, leave the cache",
        scene: "dbOnly",
        body: [
          "A cache keeps copies of values read from the database. The AWS ElastiCache docs explain that if data is written to the cache only on a cache miss, the cache is not updated when the database changes, so it can hold **stale data**.",
          "This scene is a local run recorded on one machine with PostgreSQL 17.12 and Redis 7.4.12 in Docker. Ten keys start at v0. The app updates PostgreSQL only, 100 times, 10 ms apart, and reads the key back through its read path after each write. All 100 reads returned the old cached value.",
        ],
        note: {
          kind: "limit",
          text: "The cache does not know the database changed. So what if every database write also wrote the cache? That is **write-through**.",
        },
      },
      {
        keyword: "Write-through",
        title: "Write the database, then the cache",
        scene: "sync",
        body: [
          "Write-through updates the cache in the same request as every database write. The AWS docs say this keeps the cached data from going stale. The database goes first. DAX writes an item to its cache only after DynamoDB confirms the write, and a failed DynamoDB write is not cached.",
          "Under the same conditions the app wrote 100 times with __writeThrough__. All 100 reads right after the writes returned the new value. The median write latency was 3.35 ms writing PostgreSQL only and 4.87 ms with write-through.",
          "To cut write latency, **write-behind** moves the database write out of the request. In exchange, acknowledged writes can be lost if the process dies before they reach the database.",
        ],
        note: {
          kind: "cost",
          text: "Every write goes to both the database and the cache. What happens when only the cache write fails between the two?",
        },
      },
      {
        keyword: "Partial failure",
        title: "Only the cache write fails",
        scene: "oomKeep",
        body: [
          "When the cache write fails after the database commit, the database holds the new value and the cache the old one. This **partial failure** is the problem of a [dual write](dual-write) to two stores.",
          "In this scene Redis got CONFIG SET maxmemory 1 right before write 61. Its [maxmemory-policy](cache-eviction) was __noeviction__, the redis.conf default. The Redis docs say that past the memory limit this policy returns an error for commands that cache new data, while reads still work. Every SET after that failed and the app left the old value in place. The remaining 40 reads returned old values, and after the last write all 10 keys differed from PostgreSQL. 1500 ms later all 10 still did.",
        ],
        note: {
          kind: "limit",
          text: "A cached value with no expiry stays wrong until the next successful write. What if the app deleted the key when the cache write fails?",
        },
      },
      {
        keyword: "Invalidation",
        title: "Delete the key on failure",
        scene: "oomDelete",
        body: [
          "When the cache write fails, **invalidation** deletes the key. The next read misses the cache and reads the database.",
          "The same run with the failure handling switched to delete (onCacheFailure delete). All 40 failed writes deleted their key, and all 100 reads returned the new value. The SET that refills a deleted key on a read failed too, so every later read of those keys went to PostgreSQL.",
        ],
        note: {
          kind: "limit",
          text: "If Redis cannot be reached at all, the DEL fails too. Nor does the cache learn about writes that reach the database another way. Can the time a stale value lives be bounded?",
        },
      },
      {
        keyword: "TTL",
        title: "Bound stale values with a TTL",
        scene: "bypassTtl",
        body: [
          "With a **TTL** on every cached value, a stale value lives only until it expires. The AWS docs recommend adding a TTL to write-through to keep unread data from filling the cache. The same docs say a TTL does not guarantee a value is not stale; it keeps data from getting too stale and makes the cache refresh from the database now and then.",
          "This scene wrote 100 times with a 1000 ms TTL, and then another writer updated the 10 rows in PostgreSQL directly. The app read the 10 keys every 50 ms, and all 10 returned the new value within 1035 ms. The DAX docs likewise say a write made directly to DynamoDB stays invisible through DAX until the item's TTL expires.",
        ],
      },
    ],
  },
};
