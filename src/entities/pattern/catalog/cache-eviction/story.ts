import type { SceneId } from "@/entities/pattern/catalog/cache-eviction/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cache-eviction.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/cache-eviction에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (redis:7.4의 Redis 7.4.12).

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
        term: "maxmemory",
        gloss: "Redis가 데이터에 쓸 메모리 상한입니다. 넘으면 maxmemory-policy대로 키를 지웁니다.",
      },
      {
        term: "적중률",
        gloss:
          "읽기 중 캐시에서 값을 찾은 비율입니다. Redis 문서는 INFO의 keyspace_hits와 keyspace_misses로 계산합니다.",
      },
      {
        term: "LRU",
        gloss: "가장 오래 쓰이지 않은 키를 지우는 규칙입니다.",
      },
      {
        term: "스캔 오염",
        gloss:
          "한 번만 읽힐 키 여러 개가 지나가며 자주 읽히는 키를 캐시에서 밀어내는 일입니다. ARC 논문의 표현에서 따온 말입니다.",
      },
      {
        term: "LFU",
        gloss: "가장 적게 읽힌 키를 지우는 규칙입니다.",
      },
      {
        term: "volatile-ttl",
        gloss: "TTL이 있는 키 중 남은 TTL이 가장 짧은 키를 지우는 Redis 정책입니다.",
      },
    ],
    chapters: [
      {
        keyword: "maxmemory",
        title: "메모리 한도에서 쓰기 거부하기",
        scene: "noeviction",
        body: [
          "Redis의 **maxmemory**는 데이터에 쓸 메모리 상한입니다. 데이터를 더하는 명령이 들어올 때 사용량이 한도를 넘으면 Redis는 __maxmemory-policy__에 따라 키를 지웁니다. 64비트에서 기본값은 0으로 한도가 없고, Redis 7.4의 기본 정책은 noeviction입니다. noeviction은 키를 지우지 않고 새 데이터를 넣는 명령에 오류를 돌려주며, 읽기는 그대로 처리합니다.",
          "이 장면은 한 머신의 Docker에서 Redis 7.4.12로 기록한 로컬 실행입니다. maxmemory 5mb에서 1000바이트 값을 가진 키 2만 개를 Zipf 분포(s=1)로 10만 번 읽었습니다. 읽을 때마다 GET을 보내고, 없으면 원본에서 읽은 셈 치고 SET했습니다. 막대 하나가 읽기 5000번의 **적중률**이고, 적중률은 앱이 GET 결과로 셌습니다.",
          "키 약 3,700개가 찬 뒤로 SET은 OOM 오류로 거부됐습니다. 미스 23,460번 중 19,710번의 SET이 거부됐고, 적중률은 76.5%였습니다.",
        ],
        note: {
          kind: "limit",
          text: "미스마다 쓰기 오류가 났고, 처음 찬 키 말고는 캐시에 들어가지 못했습니다. 자리가 없을 때 가장 오래 안 쓴 키를 지우면 어떨까요? 이 규칙이 **LRU**입니다.",
        },
      },
      {
        keyword: "LRU",
        title: "가장 오래 안 쓴 키 지우기",
        scene: "lru",
        body: [
          "**LRU**(least recently used)는 가장 오래 쓰이지 않은 키를 지웁니다. Redis 문서는 일부 키가 나머지보다 훨씬 자주 읽히면 allkeys-lru를 쓰라고 하고, 다른 정책을 고를 이유가 없을 때의 기본 선택으로 권합니다.",
          "Redis의 LRU는 근사입니다. 키 몇 개를 무작위로 뽑아 가장 오래 안 쓴 키를 지우고, 뽑는 수는 __maxmemory-samples__(기본 5)입니다. 문서는 거듭제곱 분포의 접근에서 실제 LRU와 차이가 거의 없었다고 적습니다.",
          "같은 읽기를 allkeys-lru로 돌렸습니다. 거부된 SET은 없었고, 키 21,781개가 축출됐습니다. 적중률은 74.5%였습니다.",
          "noeviction의 76.5%보다 낮지만, 인기 순위가 바뀌지 않는 한 가지 워크로드의 결과입니다. noeviction은 메모리가 찬 뒤로 새 키를 하나도 넣지 못했습니다.",
        ],
        note: {
          kind: "limit",
          text: "LRU는 최근에 읽었는지만 봅니다. 한 번만 읽고 말 키 수만 개가 한꺼번에 지나가면 어떻게 될까요?",
        },
      },
      {
        keyword: "스캔 오염",
        title: "한 번의 스캔이 인기 키를 밀어내는 문제",
        scene: "scanLru",
        body: [
          "LRU에서는 방금 읽은 키가 가장 늦게 지워집니다. 배치나 크롤러가 많은 키를 한 번씩 읽으면, 다시 읽히지 않을 그 키들이 인기 키를 밀어냅니다. 이 페이지는 이 일을 **스캔 오염**이라고 부릅니다. ARC 논문은 한 번만 읽히는 순차 요청이 캐시를 오염시키지 않고 지나가게 하는 성질을 scan-resistant라고 부르는데, 이 표현에서 따온 말입니다. Caffeine 문서는 LRU가 전체 스캔 같은 경우 적중률이 낮을 수 있다고 적고, ARC 논문은 LRU가 최근성은 잡지만 빈도는 잡지 못한다고 정리합니다.",
          "이 장면은 allkeys-lru로 6만 번 읽은 뒤, 다른 키 2만 개를 한 번씩 읽는 스캔을 넣고 다시 4만 번 읽었습니다. 상위 키 100개 중 캐시에 있던 키는 스캔 직전 96개, 스캔 직후 4개였습니다. 적중률은 스캔 전 구간 74.9%에서 스캔 직후 구간 60.6%로 떨어졌고, 세 번째 구간에서 73.0%까지 올라왔습니다.",
        ],
        note: {
          kind: "limit",
          text: "최근성만으로는 한 번 읽은 키와 자주 읽는 키를 가리지 못합니다. 그렇다면 얼마나 자주 읽혔는지 세어 두면 어떨까요? 이 아이디어가 **LFU**입니다.",
        },
      },
      {
        keyword: "LFU",
        title: "자주 읽은 키 남기기",
        scene: "scanLfu",
        body: [
          "**LFU**(least frequently used)는 가장 적게 읽힌 키를 지웁니다. Redis는 4.0부터 allkeys-lfu와 volatile-lfu를 제공합니다. 키마다 8비트 확률 카운터를 두고, 읽을수록 오르지만 값이 클수록 오를 확률이 낮아집니다. 새 키는 읽힐 기회를 얻도록 카운터 5에서 시작합니다. 지울 키는 LRU처럼 표본을 뽑아 고릅니다.",
          "같은 스캔을 allkeys-lfu로 돌렸습니다. 상위 키 100개는 스캔 전후 모두 100개가 남았고, 적중률은 79.6%에서 78.2%로 거의 그대로였습니다. 스캔 키는 2만 개 중 1,018개만 캐시에 남았습니다. 스캔 없이 10만 번 읽은 실행에서도 allkeys-lfu의 적중률은 78.2%로 allkeys-lru의 74.5%보다 높았습니다.",
        ],
        note: {
          kind: "cost",
          text: "빈도는 과거를 기억합니다. ARC 논문은 LFU가 최근 기록을 거의 보지 않아, 더 이상 쓰이지 않는 키가 높은 카운트로 남는다고 지적합니다. Redis는 __lfu-decay-time__(기본 1분)마다 쓰이지 않은 카운터를 낮춰 이를 줄입니다. 지울 키를 앱이 직접 표시할 수는 없을까요?",
        },
      },
      {
        keyword: "volatile-ttl",
        title: "TTL 붙은 키만 후보로 두기",
        scene: "volatileTtl",
        body: [
          "volatile 정책은 만료 시간(TTL)이 있는 키만 지웁니다. **volatile-ttl**은 그중 남은 TTL이 가장 짧은 키를 지웁니다. Redis 문서는 앱이 축출 후보를 가려 짧은 TTL을 줄 수 있을 때 volatile-ttl을 쓰라고 합니다.",
          "이 장면은 모든 SET에 인기와 무관한 무작위 TTL(600초에서 3599초)을 붙여 volatile-ttl로 돌렸습니다. 적중률은 72.7%로, 키를 무작위로 지우는 allkeys-random의 73.0%와 비슷했습니다.",
          "TTL 있는 키가 없으면 volatile 정책은 noeviction처럼 동작합니다. TTL 없이 volatile-lru로 같은 읽기를 돌리자 키를 하나도 지우지 못했고, SET 19,710번이 거부돼 noeviction과 같은 결과가 나왔습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "maxmemory",
        gloss:
          "The memory limit Redis uses for data. Past it, Redis evicts keys by maxmemory-policy.",
      },
      {
        term: "Hit ratio",
        gloss:
          "The share of reads that found the value in the cache. The Redis docs compute it from keyspace_hits and keyspace_misses.",
      },
      {
        term: "LRU",
        gloss: "Evict the key that has gone unused the longest.",
      },
      {
        term: "Scan pollution",
        gloss:
          "Many keys read only once pass through and push frequently read keys out. The term follows the ARC paper's wording.",
      },
      {
        term: "LFU",
        gloss: "Evict the key that has been read the fewest times.",
      },
      {
        term: "volatile-ttl",
        gloss: "The Redis policy that evicts, among keys with a TTL, the one closest to expiring.",
      },
    ],
    chapters: [
      {
        keyword: "maxmemory",
        title: "Refuse writes at the memory limit",
        scene: "noeviction",
        body: [
          "Redis **maxmemory** is the memory limit for data. When a command that adds data arrives and usage is over the limit, Redis evicts keys by __maxmemory-policy__. On 64-bit systems the default is 0, no limit, and the Redis 7.4 default policy is noeviction. Noeviction evicts nothing and returns an error for commands that cache new data, while reads still work.",
          "This scene is a local run recorded on one machine with Redis 7.4.12 in Docker. With maxmemory 5mb, 20,000 keys with 1000-byte values were read 100,000 times in a Zipf order (s = 1). Each read sent GET and, on a miss, a SET as if the value came from the origin. Each bar is the **hit ratio** of 5000 reads, counted by the app from the GET results.",
          "Once about 3,700 keys were in, SETs were refused with OOM errors. Of 23,460 misses, 19,710 SETs were refused, and the hit ratio was 76.5%.",
        ],
        note: {
          kind: "limit",
          text: "Every miss ended in a write error, and no key beyond the first ones got in. What if Redis evicted the key unused the longest when there is no room? That rule is **LRU**.",
        },
      },
      {
        keyword: "LRU",
        title: "Evict the least recently used key",
        scene: "lru",
        body: [
          "**LRU** (least recently used) evicts the key that has gone unused the longest. The Redis docs say to use allkeys-lru when a subset of keys is read far more often than the rest, and call it a good default when there is no reason to prefer another policy.",
          "Redis LRU is an approximation. It samples a few keys at random and evicts the one idle the longest; the sample size is __maxmemory-samples__ (default 5). The docs say that with a power-law access pattern the difference from true LRU was minimal.",
          "The same reads ran under allkeys-lru. No SET was refused, and 21,781 keys were evicted. The hit ratio was 74.5%.",
          "That is below the 76.5% of noeviction, but it comes from one workload whose popularity ranking never changes. Once memory was full, noeviction let no new key in.",
        ],
        note: {
          kind: "limit",
          text: "LRU looks only at how recently a key was read. What happens when tens of thousands of keys that are read once pass through at once?",
        },
      },
      {
        keyword: "Scan pollution",
        title: "One scan pushes the hot keys out",
        scene: "scanLru",
        body: [
          "Under LRU, the key just read is the last to go. When a batch job or a crawler reads many keys once each, those keys, never read again, push the hot keys out. This page calls it **scan pollution**, after the ARC paper, which calls a policy scan-resistant when it lets one-time sequential requests pass through without polluting the cache. The Caffeine docs say LRU may have a poor hit rate in cases like full scans, and the ARC paper notes that LRU captures recency but not frequency.",
          "This scene read 60,000 times under allkeys-lru, then ran a scan reading 20,000 other keys once each, then read 40,000 times more. Of the top 100 keys, 96 were cached right before the scan and 4 right after it. The hit ratio fell from 74.9% in the window before the scan to 60.6% in the window after it, and had climbed to 73.0% by the third window.",
        ],
        note: {
          kind: "limit",
          text: "Recency alone cannot tell a key read once from a key read often. So what if the cache counted how often each key is read? That idea is **LFU**.",
        },
      },
      {
        keyword: "LFU",
        title: "Keep the keys read most often",
        scene: "scanLfu",
        body: [
          "**LFU** (least frequently used) evicts the key read the fewest times. Redis has offered allkeys-lfu and volatile-lfu since 4.0. Each key has an 8-bit probabilistic counter that rises with reads, less likely the higher it is. A new key starts at 5 so it has a chance to collect hits. The key to evict is picked from a sample, as with LRU.",
          "The same scan ran under allkeys-lfu. All 100 top keys stayed cached before and after the scan, and the hit ratio barely moved, from 79.6% to 78.2%. Only 1,018 of the 20,000 scan keys stayed cached. Without a scan, 100,000 reads under allkeys-lfu also had a higher hit ratio, 78.2%, than allkeys-lru, 74.5%.",
        ],
        note: {
          kind: "cost",
          text: "Frequency remembers the past. The ARC paper points out that LFU pays almost no attention to recent history, so keys no longer used keep high counts. Redis lowers idle counters every __lfu-decay-time__ minutes (default 1) to soften this. Could the app mark which keys to evict itself?",
        },
      },
      {
        keyword: "volatile-ttl",
        title: "Only keys with a TTL are candidates",
        scene: "volatileTtl",
        body: [
          "The volatile policies evict only keys that have an expiry (TTL). **volatile-ttl** evicts the one with the shortest remaining TTL. The Redis docs suggest volatile-ttl when the app can tell which keys are good candidates for eviction and give them short TTLs.",
          "This scene ran volatile-ttl with a random TTL of 600 to 3599 s, unrelated to popularity, on every SET. The hit ratio was 72.7%, close to the 73.0% of allkeys-random, which evicts keys at random.",
          "With no keys that have a TTL, the volatile policies behave like noeviction. The same reads under volatile-lru with no TTLs evicted no key and refused 19,710 SETs, the same as noeviction.",
        ],
      },
    ],
  },
};
