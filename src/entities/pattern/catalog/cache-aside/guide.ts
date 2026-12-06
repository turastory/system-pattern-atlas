import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cache-aside.tsv
// 기록한 실행은 research/verify/cache-aside에서 한 머신의 Docker로 돌린 로컬 실행입니다
// (redis:7.4의 Redis 7.4.12, postgres:17.12).
export const guide: PatternGuide = {
  origin:
    "Microsoft Azure 아키텍처 센터는 이 패턴을 리드 스루를 제공하지 않는 캐시에서 애플리케이션이 리드 스루를 흉내 내는 방법으로 설명합니다. AWS ElastiCache 문서는 같은 전략을 지연 로딩(lazy loading)이라 부릅니다. Facebook은 2013년 memcache 논문에서 요청이 올 때 채우는 look-aside 캐시라고 부릅니다.",
  whenToUse: [
    "캐시가 원본을 직접 읽지 못할 때. Microsoft 문서는 캐시가 리드 스루와 라이트 스루를 제공하지 않을 때 이 패턴을 쓰라고 합니다. Facebook의 memcache처럼 웹 서버가 캐시와 DB를 각각 읽고 채우는 구성이 여기에 해당합니다.",
    "어떤 데이터를 읽을지 미리 알 수 없을 때. 이 패턴은 요청된 데이터만 캐시에 넣습니다. AWS 문서는 대부분의 데이터가 요청되지 않는다고 설명합니다. 기록한 실행에서 키 200개를 600번 읽자 캐시에 남은 키는 미스 수와 같은 137개였습니다.",
    "캐시 노드를 잃어도 서비스가 계속 돌아야 할 때. AWS 문서는 노드가 빈 노드로 바뀌어도 애플리케이션이 지연이 늘어난 채 동작하고, 미스마다 DB를 읽으며 캐시가 다시 채워진다고 설명합니다.",
  ],
  whenNotToUse: [
    "쓰기 직후 새 값을 바로 읽어야 할 때. Microsoft 문서는 쓰기와 다음 읽기 사이에 읽기가 미스를 보거나 잠시 낡은 값을 볼 수 있다고 설명합니다. 기록한 실행에서 DB를 먼저 바꾸고 지우는 순서로도 20번 시험에서 읽기 3번이 옛 가격을 받았습니다. 읽기가 늦게 SET하는 순서를 일부러 만들자 옛 값이 그 SET의 TTL 3초가 끝날 때까지 남았습니다.",
    "대부분의 요청이 캐시에 히트하지 않을 때. Microsoft 문서는 이때 캐시를 확인하고 채우는 부담이 이득보다 클 수 있다고 설명합니다. AWS 문서는 미스 한 번이 캐시 요청, DB 쿼리, 캐시 쓰기의 세 번 왕복이라고 합니다. 기록한 실행의 미스 p50은 0.99ms로 히트 p50 0.28ms보다 길었습니다.",
    "데이터가 고정돼 있고 캐시에 다 들어갈 때. Microsoft 문서는 이때 시작할 때 캐시를 채우고 만료되지 않게 하라고 권합니다.",
    "민감하거나 보안에 관련된 데이터일 때. Microsoft 문서는 여러 애플리케이션이나 사용자가 캐시를 함께 쓸 때 이런 데이터는 늘 원본에서 읽으라고 합니다.",
  ],
  cases: [
    {
      title: "Facebook memcache",
      scenario:
        "웹 서버가 memcache를 먼저 읽고, 없으면 DB에서 읽어 채우는 look-aside 캐시입니다. 쓰기는 DB에 SQL을 보낸 뒤 memcache에 delete를 보내고, 지우기가 멱등이라 값을 고쳐 쓰지 않습니다. 늦게 도착한 SET과 썬더링 허드는 lease 토큰으로 막았고, 취약한 키의 최고 DB 쿼리율이 초당 17K에서 1.3K로 줄었습니다.",
      sourceLabel: "Nishtala et al., Scaling Memcache at Facebook (NSDI 2013)",
      sourceUrl:
        "https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala",
    },
    {
      title: "Uber CacheFront",
      scenario:
        "Docstore 쿼리 엔진 안에 둔 통합 캐시로, 글에서는 cache aside 전략이라 부릅니다. Redis에서 먼저 읽고 나머지 행은 저장 엔진에서 읽은 뒤 Redis를 비동기로 채웁니다. 항목은 기본 TTL 5분으로 만료되고, MySQL binlog를 따라가는 Flux로 무효화해 DB 변경 뒤 몇 초 안에 캐시를 맞춥니다. 운영 중 초당 4천만 요청 이상을 처리합니다.",
      sourceLabel: "Uber Engineering: How Uber Serves over 40 Million Reads per Second (2024)",
      sourceUrl:
        "https://www.uber.com/blog/how-uber-serves-over-40-million-reads-per-second-using-an-integrated-cache/",
    },
    {
      title: "AWS ElastiCache 지연 로딩",
      scenario:
        "AWS 문서의 지연 로딩 의사 코드입니다. cache.get이 null이면 DB를 조회해 cache.set으로 넣고, TTL 예시로 300초를 씁니다. 같은 문서는 TTL이 값이 낡지 않음을 보장하지는 않지만 너무 낡는 것을 막는다고 설명합니다.",
      sourceLabel: "Amazon ElastiCache: Caching strategies",
      sourceUrl: "https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html",
    },
  ],
  alternatives: [
    {
      name: "리드 스루",
      slug: "read-through",
      reason:
        "미스 때 애플리케이션이 직접 채우는지 캐시 계층이 원본에서 채우는지의 차이입니다. Ehcache 문서는 캐시가 원본 읽기를 맡으면 썬더링 허드 문제를 캐시가 풀 수 있다고 설명합니다.",
    },
    {
      name: "읽기 복제본",
      slug: "read-replica",
      reason: "리더의 읽기 부하를 복제본으로 나누거나 캐시로 흡수하는 두 방법입니다.",
    },
    {
      name: "라이트 스루",
      slug: "write-through",
      reason:
        "쓰기 직후의 낡은 값이 문제일 때 함께 씁니다. Microsoft 문서는 라이트 스루가 저장소와 캐시를 같은 쓰기에서 바꿔 쓰기 직후 새 값을 읽게 한다고 설명합니다.",
    },
    {
      name: "캐시 축출 정책",
      slug: "cache-eviction",
      reason: "채우기만 하는 캐시는 메모리 한도에서 어떤 키를 버릴지 축출 정책에 기댑니다.",
    },
  ],
};
