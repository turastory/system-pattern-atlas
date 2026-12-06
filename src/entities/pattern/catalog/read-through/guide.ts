import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/read-through.tsv
// 기록한 실행은 research/verify/read-through에서 한 머신으로 돌린 로컬 실행입니다
// (캐시는 클라이언트 프로세스 메모리, 원본은 Docker의 postgres:17.12).
export const guide: PatternGuide = {
  origin:
    "Oracle Coherence 문서는 캐시에 없는 키를 요청받은 Coherence가 CacheStore에 원본에서 읽게 하고, 그 값을 캐시에 넣은 뒤 돌려주는 것을 리드 스루 캐싱이라 부릅니다. Ehcache 문서는 원본을 읽을 줄 아는 로더를 캐시에 설정하고, 미스면 캐시가 그 로더를 부르는 패턴으로 설명합니다.",
  whenToUse: [
    "여러 곳의 캐시 채우기 코드를 한곳에 모으고 싶을 때. Ehcache 문서는 원본 읽기와 쓰기를 캐시에 맡기면 애플리케이션 코드가 덜 어수선해진다고 설명합니다. 애플리케이션은 get만 부르고, 미스를 채우는 코드는 로더 하나에 있습니다.",
    "인기 키 하나에 동시 미스가 몰릴 때. Caffeine의 LoadingCache는 같은 키를 로드하는 중이면 다른 get이 그 로드를 기다려 결과를 받습니다. 기록한 실행에서 빈 키 하나를 동시에 읽은 get 50개는 합치기를 켜면 DB 쿼리 1번, 끄면 50번이었습니다.",
    "쓰기도 같은 캐시 계층을 거치게 할 수 있을 때. Amazon DAX는 읽기 미스를 DynamoDB에서 채우고, DAX 클라이언트로 한 쓰기는 DynamoDB에 쓴 뒤 항목 캐시도 바꿉니다.",
  ],
  whenNotToUse: [
    "다른 경로가 원본을 직접 바꿀 때. 로더는 미스일 때만 원본을 읽습니다. DAX 문서는 DAX를 거치지 않고 DynamoDB를 고치면 DAX 항목의 TTL이 끝날 때까지 두 값이 다르다고 설명합니다. 기록한 실행에서 expireAfterWrite 2초의 캐시는 DB가 바뀐 뒤 1.6초 동안 옛 값을 줬습니다.",
    "캐시 계층에 원본을 읽는 코드를 둘 수 없을 때. Microsoft 문서는 리드 스루를 제공하지 않는 캐시에서는 애플리케이션이 데이터를 관리해야 한다고 설명합니다. 이때는 캐시 어사이드를 씁니다.",
    "캐시 뒤의 DB 읽기가 코드에서 보여야 할 때. Ehcache 문서는 원본 읽기를 캐시에 맡기는 방식의 단점으로 코드 경로가 덜 직접 보인다는 점을 듭니다.",
  ],
  cases: [
    {
      title: "Amazon DynamoDB Accelerator (DAX)",
      scenario:
        "DynamoDB 앞의 캐시입니다. GetItem이 미스면 DAX가 DynamoDB에 GetItem을 보내 받은 항목을 항목 캐시에 넣고 돌려줍니다. 항목은 TTL과 LRU에 따라 남고, 그동안 DAX는 DynamoDB를 다시 읽지 않습니다. 쓰기는 라이트 스루로 처리하고, DynamoDB를 직접 고친 변경은 TTL이 끝날 때까지 DAX에 보이지 않습니다.",
      sourceLabel: "Amazon DynamoDB: DAX and DynamoDB consistency models",
      sourceUrl:
        "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.consistency.html",
    },
    {
      title: "groupcache",
      scenario:
        "Go의 분산 캐시이자 캐시 채우기 라이브러리입니다. 복제된 프로세스 전체에서 한 프로세스의 로드 한 번만 캐시를 채우고, 그 값을 모든 호출자에게 나눠 줍니다. 만료 시간도 명시적 축출도 없습니다. dl.google.com과 Blogger 일부가 운영에서 씁니다.",
      sourceLabel: "golang/groupcache README",
      sourceUrl: "https://github.com/golang/groupcache",
    },
    {
      title: "Caffeine LoadingCache",
      scenario:
        "JVM 캐시 라이브러리 Caffeine에서 CacheLoader를 붙인 캐시입니다. get이 미스면 로더를 부르고, 같은 키를 로드하는 중이면 그 결과를 기다립니다. refreshAfterWrite가 지난 키를 읽으면 옛 값을 주고 비동기로 다시 읽습니다. Spring Boot에서는 CacheLoader 빈이 CaffeineCacheManager에 연결됩니다.",
      sourceLabel: "Caffeine: LoadingCache",
      sourceUrl:
        "https://github.com/ben-manes/caffeine/blob/master/caffeine/src/main/java/com/github/benmanes/caffeine/cache/LoadingCache.java",
    },
  ],
  alternatives: [
    {
      name: "캐시 어사이드",
      slug: "cache-aside",
      reason:
        "미스 때 애플리케이션이 직접 채우는지 캐시 계층이 원본에서 채우는지의 차이입니다. Facebook의 memcache처럼 캐시가 원본을 모르는 구성에서는 웹 서버가 DB를 읽어 채웁니다.",
    },
    {
      name: "라이트 스루",
      slug: "write-through",
      reason:
        "읽기를 캐시 계층이 채우는 구성에서 쓰기도 캐시를 거쳐 캐시와 DB를 맞춥니다. DAX가 두 방식을 함께 씁니다.",
    },
    {
      name: "요청 합치기",
      slug: "request-coalescing",
      reason:
        "같은 키의 동시 로드를 하나로 묶는 일만 애플리케이션 코드에서 할 수 있습니다. Go의 singleflight는 키마다 실행을 하나로 두고, 중복 호출자는 그 결과를 함께 받습니다.",
    },
    {
      name: "만료 값 먼저 응답",
      slug: "stale-while-revalidate",
      reason:
        "만료 전에 미리 다시 읽는 대신, 만료된 값을 정한 시간 동안 먼저 주고 뒤에서 새로 고칩니다. HTTP에서는 Cache-Control의 stale-while-revalidate로 그 시간을 정합니다.",
    },
  ],
};
