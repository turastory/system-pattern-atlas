import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cache-eviction.tsv
// 수치는 research/verify/cache-eviction에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (redis:7.4의 Redis 7.4.12, maxmemory 5mb, 키 2만 개를 Zipf 분포로 읽기).
export const guide: PatternGuide = {
  origin:
    "LRU(least recently used)와 LFU(least frequently used)는 페이지 교체와 캐시 정책에서 온 이름입니다. ARC 논문은 LRU가 최근성(recency)을, LFU가 빈도(frequency)를 본다고 정리합니다.",
  whenToUse: [
    "캐시 메모리에 상한을 둘 때. Redis는 데이터를 더하는 명령이 들어올 때 사용량이 maxmemory를 넘으면, maxmemory-policy에 따라 한도 아래로 돌아갈 때까지 키를 지웁니다. 64비트에서 maxmemory 기본값은 0으로 한도가 없고, Redis 7.4의 기본 정책은 지우지 않고 쓰기를 거부하는 noeviction입니다.",
    "일부 키가 읽기 대부분을 차지할 때. Redis 문서는 이럴 때 allkeys-lru를 쓰라고 하고, 다른 정책을 고를 이유가 없으면 기본 선택으로 권합니다. 기록한 로컬 실행에서 앱이 센 Zipf 분포 읽기 10만 번의 적중률은 allkeys-lru 74.5%, allkeys-lfu 78.2%, allkeys-random 73.0%였습니다.",
    "배치나 크롤러가 많은 키를 한 번씩 읽을 때. 이런 스캔은 LRU에서 인기 키를 밀어냅니다. 기록한 로컬 실행에서 키 2만 개를 한 번씩 읽는 스캔 뒤 상위 키 100개 중 캐시에 남은 수는 allkeys-lru 4개, allkeys-lfu 100개였습니다.",
    "앱이 먼저 버려도 될 키를 TTL로 표시할 수 있을 때. Redis 문서는 이럴 때 volatile-ttl을 쓰라고 합니다. volatile-ttl은 TTL이 있는 키 중 남은 TTL이 가장 짧은 키를 지웁니다.",
  ],
  whenNotToUse: [
    "원본 데이터와 캐시를 한 인스턴스에 섞을 때. Redis 문서는 캐시 항목이 원본의 복사본이라서 지워도 대개 안전하다고 설명합니다. 지우면 안 되는 키와 섞을 때는 volatile-lru, volatile-random 같은 정책을 쓸 수 있지만, 문서는 가능하면 인스턴스를 둘로 나누라고 권합니다.",
    "volatile 정책을 쓰는데 TTL 없는 키가 대부분일 때. Redis 문서에 따르면 TTL 있는 키가 없으면 volatile 정책은 noeviction처럼 동작합니다. 기록한 로컬 실행에서 TTL 없이 volatile-lru를 쓰자 키를 하나도 지우지 못했고, SET 19,710번이 noeviction과 똑같이 거부됐습니다.",
    "인기 키가 자주 바뀌는데 빈도만 볼 때. ARC 논문은 LFU가 최근 기록을 거의 보지 않아, 더 이상 쓰이지 않는 키가 높은 카운트로 남는다고 지적합니다. Redis는 lfu-decay-time(기본 1분)마다 쓰이지 않은 카운터를 낮춰 이를 줄입니다.",
  ],
  cases: [
    {
      title: "Redis maxmemory-policy",
      scenario:
        "maxmemory에 닿으면 정책에 따라 키를 지웁니다. LRU, LFU, volatile-ttl은 모두 무작위 표본으로 근사하고, 표본 수는 maxmemory-samples(기본 5)입니다. LFU는 키마다 8비트 확률 카운터를 두고 새 키를 5에서 시작합니다.",
      sourceLabel: "Redis docs: Key eviction",
      sourceUrl: "https://redis.io/docs/latest/develop/reference/eviction/",
    },
    {
      title: "Amazon ElastiCache",
      scenario:
        "기본 파라미터 그룹의 maxmemory-policy는 TTL 있는 키만 지우는 volatile-lru입니다. 문서는 noeviction이면 노드가 가득 찰 때 쓰기가 OOM 오류로 실패한다고 적고, allkeys-lru를 권합니다.",
      sourceLabel: "Amazon ElastiCache User Guide: Engine specific parameters",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/ParameterGroups.Engine.html",
    },
    {
      title: "Memcached segmented LRU",
      scenario:
        "Memcached 1.5.0부터 LRU를 HOT, WARM, COLD로 나눕니다. 두 번 이상 읽힌 항목만 WARM에 들어가고, 축출은 COLD 끝에서 합니다. WARM은 오래된 글을 읽는 크롤러 같은 스캔 부하의 완충 역할을 합니다.",
      sourceLabel: "Memcached blog: Replacing the cache replacement algorithm in memcached",
      sourceUrl: "https://memcached.org/blog/modern-lru/",
    },
    {
      title: "Caffeine (Java)",
      scenario:
        "Window TinyLFU 정책을 씁니다. 작은 LRU 창에 먼저 넣고, 빈도 스케치로 추정한 과거 사용 빈도로 TinyLfu가 받아들인 항목만 큰 Segmented LRU로 옮깁니다. 문서는 LRU가 전체 스캔 같은 경우 적중률이 낮을 수 있다고 적습니다.",
      sourceLabel: "Caffeine wiki: Efficiency",
      sourceUrl: "https://github.com/ben-manes/caffeine/wiki/Efficiency",
    },
  ],
  alternatives: [
    {
      name: "캐시 어사이드",
      slug: "cache-aside",
      reason:
        "요청된 데이터만 캐시에 넣어, 읽히지 않는 값이 메모리를 차지하는 일을 줄입니다. 채우기만 하는 캐시는 메모리 한도에서 어떤 키를 버릴지 축출 정책에 기댑니다.",
    },
    {
      name: "라이트 스루",
      slug: "write-through",
      reason:
        "쓰기마다 캐시에도 넣어 읽히지 않는 값까지 메모리를 차지합니다. AWS 문서는 TTL을 더해 낭비되는 공간을 줄이라고 권합니다.",
    },
  ],
};
