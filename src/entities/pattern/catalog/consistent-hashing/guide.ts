import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/consistent-hashing.tsv
// 수치는 research/verify/consistent-hashing에서 한 머신으로 기록한 로컬 실행입니다
// (호스트의 Node 24로 snippets/consistent-hashing/ring.ts에 키 10만 개, Docker의 nginx 1.30.8에 키 1만 개).
export const guide: PatternGuide = {
  origin:
    "Karger 외가 1997년 STOC 논문에서 웹 캐싱의 핫스팟을 줄이려고 제안한 이름입니다. 버킷 집합이 바뀌어도 해시 결과가 거의 바뀌지 않는다는 뜻에서 consistent라고 불렀습니다.",
  whenToUse: [
    "캐시 서버처럼 노드가 자주 늘고 줄 때. hash mod N은 N이 바뀌면 대부분의 키를 다른 노드로 보냅니다. nginx 문서는 consistent를 주면 몇 개 키만 다시 배정되어 캐시 적중률이 높아진다고 설명합니다. 기록한 로컬 실행에서 서버 4대를 5대로 늘리자 nginx hash는 키의 79.95%, hash consistent는 20.15%를 다른 서버로 보냈습니다.",
    "키를 가진 노드를 중앙 표 없이 계산으로 찾아야 할 때. 노드 목록과 해시 함수만 같으면 모든 클라이언트가 같은 노드를 고릅니다. Dynamo는 모든 노드가 어떤 키든 맡을 노드 목록을 스스로 정할 수 있게 설계했습니다.",
    "같은 키의 요청을 한 인스턴스로 모아야 할 때. Discord는 data service 앞에서 채널 ID로 consistent hash 라우팅을 해, 같은 채널의 요청을 모두 같은 인스턴스로 보냅니다.",
  ],
  whenNotToUse: [
    "키 범위로 읽는 조회가 많을 때. 해시는 가까운 키를 다른 노드에 흩어 놓습니다. MongoDB 문서는 해시 샤딩에서 범위 쿼리를 모든 샤드에 브로드캐스트할 가능성이 커진다고 설명합니다.",
    "키 몇 개에 요청이 몰릴 때. 일관 해싱은 키 수를 고르게 나눌 뿐, 인기 키의 요청은 그 키를 가진 노드 하나로 갑니다. 기록한 로컬 실행에서 인기 키 하나가 요청 1만 건 중 1,353건을 받아, 가장 바쁜 노드가 평균의 2.10배를 처리했습니다.",
    "샤드 번호가 고정되고 끝에서만 늘거나 줄 때. Lamping과 Veach의 점프 해시는 표 없이 더 고르게 나눕니다. 기록한 로컬 실행에서 노드 10개일 때 점프 해시의 노드별 키 수는 평균의 1.01배 안이었고, 점 1만 개짜리 링은 1.05배였습니다.",
  ],
  cases: [
    {
      title: "Amazon Dynamo: 가상 노드와 선호 목록",
      scenario:
        "키를 링의 시계 방향 첫 노드에 두고 다음 N-1개 노드에 복제합니다. 임의 위치 하나로는 부하가 고르지 않아 노드마다 token이라 부르는 여러 점을 줍니다. 가상 노드가 겹치는 자리는 건너뛰어 서로 다른 물리 노드만 복제 목록에 넣습니다.",
      sourceLabel: "DeCandia et al., Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)",
      sourceUrl: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    },
    {
      title: "Apache Cassandra: token 수 줄이기",
      scenario:
        "노드마다 해시 링에 token을 여러 개 줍니다. 새 노드는 다른 노드들에서 비슷한 양의 데이터를 받습니다. 2.x의 기본값은 노드당 256개였지만, token마다 링 이웃이 늘어 장애 위험과 repair 작업이 커졌습니다. 3.x부터는 결정적 token 할당기로 적은 token에서도 링을 고르게 유지합니다.",
      sourceLabel: "Apache Cassandra Documentation: Dynamo",
      sourceUrl: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html",
    },
    {
      title: "nginx: upstream hash consistent",
      scenario:
        "캐시 서버 그룹 앞의 nginx가 키를 해시해 서버를 고릅니다. consistent를 빼면 서버 추가나 제거로 대부분의 키가 다시 배정될 수 있고, 주면 ketama 일관 해싱으로 몇 개 키만 옮겨집니다. 문서는 ketama_points를 160으로 둔 Cache::Memcached::Fast와 호환된다고 적습니다.",
      sourceLabel: "nginx docs: ngx_http_upstream_module, hash",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_upstream_module.html#hash",
    },
    {
      title: "Vimeo: HAProxy의 부하 상한 일관 해싱",
      scenario:
        "영상 ID로 서버를 고르는 HAProxy 일관 해싱에 부하 상한을 더했습니다. 인기 영상이 몰린 서버가 과부하되어 한동안 least connections와 공유 memcached 캐시로 바꿨다가, 2016년 Mirrokni 외의 알고리즘을 HAProxy에 구현했고 1.7.0에 들어갔습니다. 서버마다 평균 부하의 c배까지만 받고, 꽉 찬 서버는 건너뛰어 해시 링의 다음 서버로 보냅니다. 공유 캐시 서버의 피크 송신 대역폭은 서버당 400에서 500Mbit/s였다가 100Mbit/s 아래로 줄었습니다.",
      sourceLabel:
        "Vimeo Engineering Blog: Improving load balancing with a new consistent-hashing algorithm (2016)",
      sourceUrl:
        "https://medium.com/vimeo-engineering-blog/improving-load-balancing-with-a-new-consistent-hashing-algorithm-9f1bd75709ed",
    },
    {
      title: "Discord: 채널 ID로 data service 라우팅",
      scenario:
        "data service로 가는 요청을 consistent hash로 라우팅합니다. data service는 API와 데이터베이스 사이에 있고, 메시지는 채널 ID가 키라서 같은 채널의 요청이 모두 같은 인스턴스로 갑니다.",
      sourceLabel: "Discord: How Discord Stores Trillions of Messages",
      sourceUrl: "https://discord.com/blog/how-discord-stores-trillions-of-messages",
    },
  ],
  alternatives: [
    {
      name: "샤딩",
      slug: "sharding",
      reason:
        "해시 기반 샤딩에서 샤드가 늘거나 줄 때 옮길 행을 줄입니다. Azure 샤딩 패턴은 hash(key) mod N은 대부분의 키를 다시 배정하고, 일관 해싱은 일부만 옮긴다고 설명합니다.",
    },
    {
      name: "핫 파티션",
      slug: "hot-partition",
      reason:
        "일관 해싱이 고르게 나누는 것은 키이고 요청은 아닙니다. 인기 키의 요청은 그 키를 가진 노드 하나에 몰립니다.",
    },
    {
      name: "쿼럼",
      slug: "quorum",
      reason:
        "Dynamo는 링에서 키 다음의 서로 다른 노드 N개에 복제합니다. 읽기와 쓰기 정족수는 그 N개 안에서 채웁니다.",
    },
    {
      name: "부하 분산 알고리즘",
      slug: "lb-algorithms",
      reason:
        "해시 기반 선택은 키를 지키는 대신 부하 균형을 일부 포기합니다. 요청마다 가장 한가한 서버를 고르는 방식은 키를 지키지 않습니다.",
    },
    {
      name: "스티키 세션",
      slug: "sticky-session",
      reason:
        "둘 다 같은 요청을 같은 서버로 보냅니다. 해시는 키로 서버를 계산하고, 스티키 세션은 쿠키 같은 세션 정보로 서버를 고정합니다.",
    },
  ],
};
