import type { SceneId } from "@/entities/pattern/catalog/cache-aside/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cache-aside.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/cache-aside에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (redis:7.4의 Redis 7.4.12, postgres:17.12).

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
        term: "캐시 어사이드",
        gloss:
          "애플리케이션이 캐시를 먼저 읽고, 미스면 DB에서 읽어 캐시에 넣는 방식입니다. 쓸 때는 DB를 바꾸고 캐시 키를 지웁니다.",
      },
      {
        term: "TTL",
        gloss: "캐시 키가 저절로 사라질 때까지의 시간입니다. 만료된 키를 읽으면 미스가 됩니다.",
      },
      {
        term: "무효화",
        gloss: "DB를 바꿀 때 캐시의 해당 키를 지우는 일입니다. 다음 읽기가 새 값을 채웁니다.",
      },
      {
        term: "stale set",
        gloss: "최신이 아닌 값을 캐시에 넣는 일로, Facebook memcache 논문의 용어입니다.",
      },
      {
        term: "썬더링 허드",
        gloss: "기다리던 많은 요청이 한 사건에 동시에 같은 자원으로 몰리는 현상입니다.",
        slug: "thundering-herd",
      },
      {
        term: "리스",
        gloss:
          "미스를 본 클라이언트가 받는, 그 키를 채울 권한의 토큰입니다. 그사이 키가 지워지면 무효가 됩니다.",
        slug: "lease",
      },
    ],
    chapters: [
      {
        keyword: "캐시 어사이드",
        title: "미스 때 DB에서 읽어 채우기",
        scene: "fill",
        body: [
          "**캐시 어사이드**에서 애플리케이션은 캐시를 먼저 읽습니다. 키가 없으면 DB에서 읽고, 그 값을 캐시에 넣은 뒤 돌려줍니다. 캐시는 DB를 모르고, 채우는 일은 애플리케이션 코드가 맡습니다. AWS 문서는 미스 한 번이 캐시 요청, DB 쿼리, 캐시 쓰기의 세 번 왕복이라고 설명합니다.",
          "이 장면은 한 머신의 Docker에서 Redis 7.4.12와 PostgreSQL 17.12로 기록한 로컬 실행입니다. 빈 캐시에서 키 200개를 Zipf 분포로 600번 읽었습니다. 첫 50번의 히트율은 44%, 마지막 50번은 94%였습니다. 히트 p50은 0.28ms, 미스 p50은 0.99ms였고, DB 쿼리 137번은 미스 수와 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "캐시는 DB가 바뀐 것을 모릅니다. 한 번 넣은 값은 언제 새 값으로 바뀔까요?",
        },
      },
      {
        keyword: "TTL",
        title: "TTL로 낡은 값의 수명 정하기",
        scene: "ttl",
        body: [
          "**TTL**은 키가 저절로 사라질 때까지의 시간입니다. 만료된 키를 읽으면 미스가 되어 DB에서 다시 채웁니다. AWS 문서는 TTL이 값이 낡지 않음을 보장하지는 않지만 너무 낡는 것은 막는다고 설명합니다.",
          "이 장면에서 키는 2초 TTL로 채워졌고, W는 500ms에 DB의 가격만 1007에서 1107로 바꿨습니다. 100ms마다 읽은 R은 UPDATE 뒤 1597ms 동안 1007을 받았습니다. TTL이 끝난 뒤의 미스에서 처음 1107을 읽었습니다.",
          "Microsoft 문서는 만료를 너무 짧게 잡으면 DB를 계속 다시 읽고, 너무 길게 잡으면 값이 낡는다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "TTL만으로는 바뀐 값을 TTL 동안 놓칩니다. 쓸 때 캐시 키를 바로 지우면 어떨까요? 먼저 지우고 DB를 바꾸는 순서부터 봅니다.",
        },
      },
      {
        keyword: "무효화",
        title: "캐시를 먼저 지우고 DB 바꾸기",
        scene: "deleteFirst",
        body: [
          "쓸 때 캐시 키를 지우는 일을 **무효화**라고 합니다. 다음 읽기는 미스가 되어 DB에서 새 값을 채웁니다. Facebook은 값을 고쳐 쓰지 않고 지우는 이유로 지우기가 멱등이라는 점을 듭니다.",
          "Microsoft 문서는 캐시를 먼저 지우면 DB가 바뀌기 전의 짧은 틈에 다른 클라이언트가 미스를 보고 옛 값을 다시 넣는다고 설명합니다. 이 장면은 그 순서를 일부러 만든 기록입니다. W는 DEL 뒤 R의 읽기가 끝날 때까지 기다렸다가 UPDATE했습니다. R은 미스에서 1007을 읽어 3초 TTL로 넣었고, UPDATE 뒤 2903ms 동안 1007이 읽혔습니다. 이 시간은 R이 건 TTL로 정해졌습니다.",
        ],
        note: {
          kind: "limit",
          text: "지운 자리에 옛 값이 다시 들어갔습니다. 순서를 바꿔 DB를 먼저 바꾸고 지우면 충분할까요?",
        },
      },
      {
        keyword: "stale set",
        title: "DB를 먼저 바꾸고 지우기",
        scene: "staleSet",
        body: [
          "Microsoft 문서와 Facebook은 DB를 먼저 바꾸고 캐시 키를 지웁니다. 이 순서에서도 UPDATE와 DEL 사이에는 옛 값이 보입니다. 같은 로컬 환경에서 20번 시험하자 UPDATE 응답과 DEL 응답 사이는 중앙값 0.22ms, 최대 0.54ms였고, 그 틈에 시작한 읽기 중 3번이 옛 가격을 받았습니다.",
          "더 긴 틈은 읽기 쪽에서 생깁니다. Facebook은 웹 서버가 최신이 아닌 값을 캐시에 넣는 일을 **stale set**이라 부르고, 동시 갱신의 순서가 뒤바뀔 때 생긴다고 설명합니다. 이 장면에서 R은 UPDATE 전에 1007을 읽었고, W의 UPDATE와 DEL이 끝난 뒤에 SET했습니다. R의 로드를 붙잡아 이 순서를 일부러 만들었습니다. DEL은 지울 키가 없어 0을 돌려받았고, 1007은 UPDATE 뒤 3401ms 동안 남았습니다. 이 시간도 R의 SET이 건 3초 TTL로 정해졌습니다.",
        ],
        note: {
          kind: "limit",
          text: "무효화는 그 뒤에 도착한 SET을 막지 못합니다. 이 문제는 마지막 장에서 풉니다. 그전에, 빈 키 하나에 읽기가 한꺼번에 몰리면 어떻게 될까요?",
        },
      },
      {
        keyword: "썬더링 허드",
        title: "빈 키 하나에 몰리는 미스",
        scene: "cold",
        body: [
          "미스를 본 요청은 각자 DB를 읽습니다. 빈 키 하나에 읽기가 몰리면 모두 미스를 보고 같은 쿼리를 보냅니다. 이 장면에서 50개 읽기가 같은 빈 키를 동시에 읽었고, pg_stat_statements가 센 DB 쿼리는 50번이었습니다.",
          "Facebook은 쓰기가 방금 채운 값을 계속 지워 많은 읽기가 비싼 경로로 가는 일을 **썬더링 허드**라 부릅니다. 인기 키가 만료되는 순간 요청이 원본으로 몰리는 일은 [캐시 스탬피드](cache-stampede) 항목에서 다룹니다. AWS 문서는 빈 노드로 바뀐 캐시도 미스마다 DB를 읽으며 다시 채워진다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "미스를 본 요청이 모두 DB로 갑니다. 한 요청만 DB를 읽고 나머지는 기다리게 할 수 있을까요? 그 장치가 앞 장의 stale set도 막습니다.",
        },
      },
      {
        keyword: "리스",
        title: "리스를 쥔 요청만 채우기",
        scene: "lease",
        body: [
          "Facebook은 두 문제를 **리스**로 풀었습니다. 미스를 본 클라이언트에 memcached가 키에 묶인 64비트 토큰을 주고, 클라이언트는 값을 넣을 때 그 토큰을 냅니다. 그사이 그 키에 delete가 오면 토큰이 무효가 되어 넣기가 거절됩니다. Facebook은 기본 설정으로 memcached가 키마다 10초에 한 번만 토큰을 주고, 그 안에 온 요청에는 잠시 기다리라고 답하게 했습니다. 1주일 관찰한 키에서 최고 DB 쿼리율은 리스가 없을 때 초당 17K, 있을 때 1.3K였습니다.",
          "이 장면은 그 방식을 Redis에서 흉내 낸 기록입니다. 미스를 본 R1은 SET NX PX로 리스 키에 토큰을 넣었고, W의 무효화는 값 키와 리스 키를 함께 지웠습니다. 앞 장과 같은 순서를 일부러 만들어 R1의 SET을 늦추자, 토큰이 같을 때만 넣는 __lease-set.lua__가 0을 돌려받았습니다. R1이 리스를 쥔 동안 온 R2는 3번 기다린 뒤 새 리스로 1107을 읽어 넣었고, UPDATE 뒤 16ms에 1107이 읽혔습니다.",
          "같은 리스로 앞 장의 50개 읽기를 다시 돌리자 DB 쿼리는 1번이었습니다. 나머지 49개는 10ms를 한 번 기다린 뒤 히트했습니다.",
        ],
        note: {
          kind: "cost",
          text: "기다리는 요청은 리스를 쥔 요청이 DB를 읽는 동안 늦게 응답하고, 리스 키를 위한 Redis 명령이 늘어납니다. 캐시 계층이 로드를 맡아 이 조율을 대신하는 방식은 [리드 스루](read-through) 항목에서 다룹니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cache-aside",
        gloss:
          "The application reads the cache first and, on a miss, reads the database and puts the value in the cache. On a write it updates the database and deletes the key.",
      },
      {
        term: "TTL",
        gloss: "The time until a cache key goes away by itself. Reading an expired key is a miss.",
      },
      {
        term: "Invalidation",
        gloss:
          "Deleting the cached key when the database changes, so the next read fills the new value.",
      },
      {
        term: "Stale set",
        gloss:
          "Setting a value in the cache that is not the latest, a term from Facebook's memcache paper.",
      },
      {
        term: "Thundering herd",
        gloss: "Many waiting requests rushing at one resource at once on a single event.",
        slug: "thundering-herd",
      },
      {
        term: "Lease",
        gloss:
          "A token a client gets on a miss, granting it the right to fill that key. A delete of the key in between invalidates it.",
        slug: "lease",
      },
    ],
    chapters: [
      {
        keyword: "Cache-aside",
        title: "Fill from the database on a miss",
        scene: "fill",
        body: [
          "With **cache-aside** the application reads the cache first. If the key is missing, it reads the database, puts the value in the cache and returns it. The cache knows nothing about the database; filling it is the application code's job. The AWS docs describe each miss as three trips: the request to the cache, the database query and the write to the cache.",
          "This scene is a local run recorded with Redis 7.4.12 and PostgreSQL 17.12 in Docker on one machine. It made 600 reads of 200 keys drawn from a Zipf distribution, starting from a cold cache. The hit ratio was 44% for the first 50 reads and 94% for the last 50. Hit p50 was 0.28 ms and miss p50 0.99 ms, and the 137 database queries matched the number of misses.",
        ],
        note: {
          kind: "limit",
          text: "The cache does not know when the database changes. When does a cached value get replaced by the new one?",
        },
      },
      {
        keyword: "TTL",
        title: "Bound a stale value's life with a TTL",
        scene: "ttl",
        body: [
          "A **TTL** is the time until a key goes away by itself. Reading an expired key is a miss, so the value is filled again from the database. The AWS docs say a TTL does not guarantee a value is not stale, but keeps it from getting too stale.",
          "In this scene the key was filled with a 2 s TTL, and at 500 ms W changed only the database price, from 1007 to 1107. R, reading every 100 ms, got 1007 for 1597 ms after the UPDATE. It first read 1107 on the miss after the TTL ended.",
          "The Microsoft docs say too short an expiration makes the application keep reading the database, and too long a one lets the value go stale.",
        ],
        note: {
          kind: "limit",
          text: "With a TTL alone, a change goes unseen for up to the TTL. What if a write deletes the key right away? First, the order that deletes before changing the database.",
        },
      },
      {
        keyword: "Invalidation",
        title: "Delete the key, then change the database",
        scene: "deleteFirst",
        body: [
          "Deleting the cached key on a write is **invalidation**. The next read misses and fills the new value from the database. Facebook deletes rather than updates cached values because deletes are idempotent.",
          "The Microsoft docs explain that deleting the cached item first leaves a short window before the database changes, in which another client misses and puts the old value back. This scene forces that order on purpose. After its DEL, W waited until R's read had finished before it ran the UPDATE. R read 1007 on its miss and cached it with a 3 s TTL, and 1007 was read for 2903 ms after the UPDATE. That time was set by the TTL R used.",
        ],
        note: {
          kind: "limit",
          text: "The old value went back in after the delete. Is it enough to swap the order, changing the database first and deleting after?",
        },
      },
      {
        keyword: "Stale set",
        title: "Change the database, then delete",
        scene: "staleSet",
        body: [
          "The Microsoft docs and Facebook change the database first and then delete the key. Even in this order the old value is visible between the UPDATE and the DEL. In 20 trials on the same local setup the gap between the UPDATE reply and the DEL reply had a median of 0.22 ms and a maximum of 0.54 ms, and 3 reads that started in a gap got the old price.",
          "A longer window comes from the reader's side. Facebook calls a web server setting a value that is not the latest a **stale set**, and says it happens when concurrent updates get reordered. In this scene R read 1007 before the UPDATE and set it after W's UPDATE and DEL had finished. Holding R's load made this order on purpose. The DEL found no key and returned 0, and 1007 stayed for 3401 ms after the UPDATE. That time, too, was set by the 3 s TTL of R's SET.",
        ],
        note: {
          kind: "limit",
          text: "Invalidation cannot stop a SET that arrives after it. The last chapter solves that. Before it: what happens when reads pile onto one empty key?",
        },
      },
      {
        keyword: "Thundering herd",
        title: "Misses piling onto one empty key",
        scene: "cold",
        body: [
          "Every request that sees a miss reads the database itself. When reads pile onto one empty key, they all miss and send the same query. In this scene 50 readers read the same cold key at once, and pg_stat_statements counted 50 database queries.",
          "Facebook calls it a **thundering herd** when writes keep invalidating freshly set values and many reads take the costly path. Requests rushing to the origin when a hot key expires are covered in the [cache stampede](cache-stampede) entry. The AWS docs note that a cache replaced by an empty node also refills by reading the database on each miss.",
        ],
        note: {
          kind: "limit",
          text: "Every request that missed went to the database. Can one request read it while the rest wait? The same device also stops the stale set of the previous chapter.",
        },
      },
      {
        keyword: "Lease",
        title: "Only the lease holder fills",
        scene: "lease",
        body: [
          "Facebook solved both problems with a **lease**. On a miss memcached gives the client a 64-bit token bound to the key, and the client hands it back when it sets the value. A delete for that key in between invalidates the token, and the set is refused. By default Facebook configured memcached to hand out a token only once every 10 seconds per key and to tell other requests to wait a short time. On keys watched for one week, the peak database query rate was 17K/s without leases and 1.3K/s with them.",
          "This scene copies that idea on Redis. R1 missed and put its token in a lease key with SET NX PX, and W's invalidation deleted the value key and the lease key together. With R1's SET delayed on purpose, in the same order as before, __lease-set.lua__, which stores only while the token matches, returned 0. R2, arriving while R1 held the lease, waited 3 times, took a new lease, read 1107 and stored it; 1107 was read 16 ms after the UPDATE.",
          "Running the previous chapter's 50 readers with the same lease made 1 database query. The other 49 hit after waiting 10 ms once.",
        ],
        note: {
          kind: "cost",
          text: "Waiting requests answer later while the lease holder reads the database, and the lease key adds Redis commands. Letting the cache layer own the load and do this coordination is covered in the [read-through](read-through) entry.",
        },
      },
    ],
  },
};
