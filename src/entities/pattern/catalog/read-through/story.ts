import type { SceneId } from "@/entities/pattern/catalog/read-through/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/read-through.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/read-through에서 한 머신으로 기록한 로컬 실행입니다
// (캐시는 클라이언트 프로세스 메모리, 원본은 Docker의 postgres:17.12).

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
        term: "리드 스루",
        gloss:
          "애플리케이션은 캐시에만 묻고, 캐시에 없으면 캐시가 원본에서 읽어 채운 뒤 돌려주는 방식입니다.",
      },
      {
        term: "캐시 어사이드",
        gloss: "미스 때 애플리케이션이 DB에서 읽어 캐시를 직접 채우는 방식입니다.",
        slug: "cache-aside",
      },
      {
        term: "로더",
        gloss:
          "캐시가 미스 때 부르는 원본 읽기 함수입니다. Coherence의 CacheStore, Caffeine의 CacheLoader가 그 예입니다.",
      },
      {
        term: "요청 합치기",
        gloss: "같은 키를 동시에 요청하면 원본 읽기를 한 번만 하고 결과를 나눠 받는 방식입니다.",
        slug: "request-coalescing",
      },
      {
        term: "expireAfterWrite",
        gloss: "값을 넣은 뒤 정한 시간이 지나면 그 항목을 미스로 만드는 Caffeine 설정입니다.",
      },
      {
        term: "리프레시 어헤드",
        gloss:
          "만료가 가까운 항목을 읽을 때 현재 값을 돌려주고, 뒤에서 원본을 다시 읽어 두는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "리드 스루",
        title: "앱은 캐시에만 묻기",
        scene: "load",
        body: [
          "**리드 스루**에서 애플리케이션은 캐시에만 값을 묻습니다. 캐시에 없으면 캐시가 설정된 **로더**를 불러 원본에서 읽고, 그 값을 넣은 뒤 돌려줍니다. Coherence에서는 CacheStore가, Ehcache에서는 로더가 이 일을 합니다. 미스 때 애플리케이션 코드가 원본을 읽어 채우는 **캐시 어사이드**와 다른 점입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 캐시는 이 페이지의 __readThrough.ts__를 클라이언트 프로세스 메모리에 둔 것이고, 로더는 Docker의 PostgreSQL 17.12를 읽습니다. 캐시 어사이드 항목과 같은 순서로 키 200개를 600번 읽었고, 히트율도 같게 44%에서 94%로 올랐습니다. 로더 호출 137번은 DB 쿼리 수와 같았습니다. 캐시가 프로세스 안에 있어 히트 p95는 0.001ms, 미스 p50은 0.36ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "로더를 부르는 쪽이 캐시로 바뀌었을 뿐입니다. 같은 빈 키를 동시에 읽는 요청 50개는 DB에 몇 번 갈까요?",
        },
      },
      {
        keyword: "로더",
        title: "동시 미스마다 로더 부르기",
        scene: "noCoalesce",
        body: [
          "이 장면은 같은 캐시에서 합치기를 끄고, 빈 키 하나를 get 50개가 동시에 읽은 기록입니다. 50개 모두 미스를 봤고 로더도 50번 불렸습니다. pg_stat_statements가 센 DB 쿼리도 50번이었습니다.",
          "캐시가 로드를 맡아도 구현이 같은 키의 로드를 합치지 않으면, 이 장면처럼 동시 미스마다 원본을 읽습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 키를 50번 읽었는데 DB도 50번 읽었습니다. 진행 중인 로드가 있으면 그 결과를 기다리게 하면 어떨까요?",
        },
      },
      {
        keyword: "요청 합치기",
        title: "진행 중인 로드 기다리기",
        scene: "coalesce",
        body: [
          "Caffeine의 LoadingCache는 같은 키를 다른 get이 로드하고 있으면 그 로드가 끝나길 기다려 결과를 받습니다. 다른 키의 로드는 동시에 진행합니다. groupcache는 복제된 프로세스 전체에서 한 프로세스의 로드 한 번만 캐시를 채우고, 그 값을 모든 호출자에게 나눠 줍니다. 같은 키의 동시 요청을 원본 읽기 한 번으로 묶는 이 방식을 **요청 합치기**라고 합니다.",
          "같은 get 50개에서 합치기를 켜자 로더 호출과 DB 쿼리가 1번이었고, 나머지 49개는 진행 중인 로드를 기다렸습니다. Ehcache 문서도 원본 읽기를 캐시에 맡기면 캐시가 [썬더링 허드 문제](thundering-herd)를 풀 수 있다고 설명합니다. 인기 키가 만료되는 순간의 같은 문제는 [캐시 스탬피드](cache-stampede) 항목에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "로더는 미스일 때만 원본을 읽습니다. 다른 경로가 원본을 바꾸면 캐시는 언제 알까요?",
        },
      },
      {
        keyword: "expireAfterWrite",
        title: "만료 전까지 남는 옛 값",
        scene: "bypass",
        body: [
          "DAX 문서는 DAX를 거치지 않고 DynamoDB를 고치면 DAX 항목의 TTL이 끝날 때까지 두 값이 다르다고 설명합니다. Caffeine에서 이 시간은 **expireAfterWrite**입니다. 값을 넣은 뒤 그 시간이 지나면 항목이 미스가 되어 로더가 다시 읽습니다.",
          "이 장면에서 캐시는 expireAfterWrite 2초로 1007을 넣었고, W는 500ms에 캐시를 거치지 않고 DB를 1107로 바꿨습니다. 100ms마다 get한 R은 UPDATE 뒤 1598ms 동안 1007을 받았습니다. 만료 뒤 첫 get은 미스가 되어 로드를 기다렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "만료를 줄이면 미스가 늘고, 늘리면 옛 값이 오래 남습니다. 만료 전에 미리 다시 읽어 두면 어떨까요? 쓰기까지 캐시를 거치게 하는 [라이트 스루](write-through)도 있습니다.",
        },
      },
      {
        keyword: "리프레시 어헤드",
        title: "만료 전에 미리 다시 읽기",
        scene: "refresh",
        body: [
          "Coherence의 **리프레시 어헤드**는 만료가 가까운 항목을 읽으면 현재 값을 돌려주고 뒤에서 다시 읽습니다. 만료 60초, 계수 0.5이면 30초에서 60초 사이의 읽기가 비동기 다시 읽기를 예약하고, 60초 뒤의 읽기는 동기로 원본을 읽습니다. Caffeine의 refreshAfterWrite도 그 시간이 지난 키를 읽을 때 새 값을 비동기로 읽고, 그동안 옛 값을 돌려줍니다.",
          "이 장면은 앞 장의 실행에서 expireAfterWrite를 3초로 늘리고 refreshAfterWrite 1초를 더한 기록입니다. 1100ms의 get은 1007을 0.77ms에 받았고, 캐시는 뒤에서 로드를 시작했습니다. 다음 get부터 1107이었고, UPDATE 뒤 옛 값을 받은 시간은 698ms였습니다. 2200ms에는 값이 그대로인데도 한 번 더 다시 읽었습니다.",
          "Caffeine은 다시 읽기가 실패하면 옛 값을 유지합니다. 다시 읽기는 그 시간 뒤 읽힌 키에만 일어나고, 읽히지 않은 키는 그대로 만료됩니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Read-through",
        gloss:
          "The application asks only the cache; on a miss the cache reads the source, stores the value and returns it.",
      },
      {
        term: "Cache-aside",
        gloss: "On a miss the application reads the database and fills the cache itself.",
        slug: "cache-aside",
      },
      {
        term: "Loader",
        gloss:
          "The function the cache calls on a miss to read the source, such as a Coherence CacheStore or a Caffeine CacheLoader.",
      },
      {
        term: "Request coalescing",
        gloss: "Concurrent requests for the same key share one read of the source and its result.",
        slug: "request-coalescing",
      },
      {
        term: "expireAfterWrite",
        gloss:
          "The Caffeine setting that turns an entry into a miss a fixed time after it was written.",
      },
      {
        term: "Refresh-ahead",
        gloss:
          "Reading an entry close to expiry returns the current value and reloads it from the source in the background.",
      },
    ],
    chapters: [
      {
        keyword: "Read-through",
        title: "The app asks only the cache",
        scene: "load",
        body: [
          "With **read-through** the application asks only the cache. On a miss the cache calls its configured **loader** to read the source, stores the value and returns it. In Coherence a CacheStore does this, in Ehcache a loader. That is the difference from **cache-aside**, where the application code reads the source and fills the cache on a miss.",
          "This scene is a local run recorded on one machine. The cache is this page's __readThrough.ts__ in the client process's memory, and the loader reads PostgreSQL 17.12 in Docker. It made the same 600 reads of 200 keys, in the same order, as the cache-aside entry, and the hit ratio rose the same way, from 44% to 94%. The 137 loader calls matched the number of database queries. With the cache in process, hit p95 was 0.001 ms and miss p50 0.36 ms.",
        ],
        note: {
          kind: "limit",
          text: "Only the caller of the loader has changed. How many times do 50 requests for the same cold key reach the database?",
        },
      },
      {
        keyword: "Loader",
        title: "Call the loader on every concurrent miss",
        scene: "noCoalesce",
        body: [
          "This scene is the same cache with coalescing off, with 50 gets reading one cold key at once. All 50 missed and the loader was called 50 times. pg_stat_statements also counted 50 database queries.",
          "Even when the cache owns the load, an implementation that does not merge loads of the same key reads the source once per concurrent miss, as in this scene.",
        ],
        note: {
          kind: "limit",
          text: "The key was read 50 times, and so was the database. What if gets waited for a load already in flight?",
        },
      },
      {
        keyword: "Request coalescing",
        title: "Wait for the load in flight",
        scene: "coalesce",
        body: [
          "In Caffeine's LoadingCache, a get for a key that another get is loading waits for that load and returns its value. Loads of different keys run concurrently. groupcache lets only one load in one process of a whole replicated set fill the cache and hands the value to every caller. Folding concurrent requests for a key into one read of the source is **request coalescing**.",
          "With coalescing on, the same 50 gets made 1 loader call and 1 database query, and the other 49 waited for the load in flight. The Ehcache docs also say that when the cache owns reads from the source, the cache can solve the thundering-herd problem. The same problem at the moment a hot key expires is covered in the [cache stampede](cache-stampede) entry.",
        ],
        note: {
          kind: "limit",
          text: "The loader reads the source only on a miss. When does the cache learn that another path changed the source?",
        },
      },
      {
        keyword: "expireAfterWrite",
        title: "Old values until expiry",
        scene: "bypass",
        body: [
          "The DAX docs say that when an item is changed directly in DynamoDB, bypassing DAX, the two hold different values until the DAX item's TTL expires. In Caffeine that time is **expireAfterWrite**. Once it has passed since the value was written, the entry is a miss and the loader reads it again.",
          "In this scene the cache stored 1007 with expireAfterWrite 2 s, and at 500 ms W changed the database to 1107 without going through the cache. R, calling get every 100 ms, got 1007 for 1598 ms after the UPDATE. The first get after expiry missed and waited for the load.",
        ],
        note: {
          kind: "limit",
          text: "A shorter expiry means more misses, a longer one keeps old values longer. What if the cache reloaded before expiry? [Write-through](write-through), which sends writes through the cache too, is another answer.",
        },
      },
      {
        keyword: "Refresh-ahead",
        title: "Reload before expiry",
        scene: "refresh",
        body: [
          "With Coherence **refresh-ahead**, reading an entry close to expiry returns the current value and reloads it in the background. With a 60 s expiry and a factor of 0.5, an access between 30 and 60 s schedules an asynchronous reload, and an access after 60 s reads the source synchronously. Caffeine's refreshAfterWrite likewise loads a new value asynchronously when a key past that time is read, returning the old value meanwhile.",
          "This scene is the previous run with expireAfterWrite raised to 3 s and refreshAfterWrite 1 s added. The get at 1100 ms got 1007 in 0.77 ms, and the cache started a load in the background. The next get returned 1107, and the old value was served for 698 ms after the UPDATE. At 2200 ms it reloaded once more although nothing had changed.",
          "If a refresh fails, Caffeine keeps the old value. Refreshes happen only for keys read after that time; keys that are not read simply expire.",
        ],
      },
    ],
  },
};
