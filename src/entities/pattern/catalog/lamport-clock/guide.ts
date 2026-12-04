import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/lamport-clock.tsv
// MongoDB 동작은 research/verify/lamport-clock의 실제 실행 결과입니다 (mongo:8.0, 8.0.38).
export const guide: PatternGuide = {
  origin:
    "레슬리 램포트가 1978년 CACM 논문 「Time, Clocks, and the Ordering of Events in a Distributed System」에서 제안했습니다. 물리 시계 없이 프로세스 안의 순서와 메시지만으로 happened-before 관계를 정의하고, 이 관계를 거스르지 않는 카운터 규칙 두 개를 보였습니다. 같은 논문은 이 카운터로 모든 사건을 한 줄로 세워 상호 배제를 푸는 방법과, 시스템 밖 경로가 만드는 순서 역전을 물리 시계로 막는 방법도 다룹니다.",
  whenToUse: [
    "모든 노드가 같은 순서로 명령을 적용해야 할 때. 램포트의 논문은 요청을 (카운터, 프로세스) 순서로 정렬해 중앙 조정자 없이 상호 배제를 풉니다. 각 프로세스가 같은 순서로 명령을 실행하는 상태 기계로 일반화할 수 있다고 설명합니다.",
    "오래된 정보를 걸러내야 할 때. Raft 논문은 term이 논리 시계 역할을 한다고 설명합니다. 서버는 통신할 때마다 term을 주고받아 더 큰 값으로 올리고, 오래된 term의 요청은 거부합니다.",
    "동시 쓰기를 모든 복제본이 같은 규칙으로 하나만 남길 때. COPS는 버전 번호의 상위 비트를 램포트 시계로, 하위 비트를 노드 ID로 채우고 기본으로 마지막 쓰기 승리를 씁니다. 모든 복제본이 같은 값을 고르지만 한쪽 쓰기는 버려집니다.",
  ],
  whenNotToUse: [
    "두 사건이 동시였는지 알아야 할 때. C(a) < C(b)여도 a가 b보다 먼저 일어났다는 뜻은 아닙니다. Mattern은 타임스탬프만으로 두 사건이 인과 관계인지 가릴 수 없다는 점을 중요한 결함이라 부르고 벡터 시간으로 풀었습니다.",
    "시스템 밖 경로로 이어진 사건의 순서를 지켜야 할 때. 램포트의 논문은 요청 A를 보낸 사람이 전화로 친구에게 요청 B를 부탁하면 B가 더 작은 타임스탬프를 받을 수 있다고 설명합니다. 사용자가 A의 타임스탬프를 B에 넘기거나, 동기화된 물리 시계를 써야 합니다.",
    "숫자가 실제 시각을 나타내야 할 때. 램포트 시계는 실제 시각과 관계가 없고 카운터만으로 구현할 수 있습니다. MongoDB는 램포트 논리 시계를 바탕으로 하되 벽시계에서 출발하는 하이브리드 논리 시계를 씁니다.",
  ],
  cases: [
    {
      title: "Raft: 논리 시계로 쓰는 term",
      scenario:
        "서버는 더 큰 term을 보면 자기 term을 올립니다. Raft 논문은 term이 램포트의 논리 시계처럼 동작해 오래된 리더 같은 낡은 정보를 가려낸다고 설명합니다. 후보나 리더가 자기 term이 낡았음을 알면 바로 팔로워로 돌아가고, 낡은 term의 요청은 거부됩니다.",
      sourceLabel:
        "Ongaro, Ousterhout, In Search of an Understandable Consensus Algorithm (USENIX ATC 2014)",
      sourceUrl: "https://raft.github.io/raft.pdf",
    },
    {
      title: "MongoDB: 하이브리드 논리 시계인 클러스터 시간",
      scenario:
        "멤버는 받은 $clusterTime을 넘겨 다음 쓰기의 시각을 매깁니다. MongoDB 엔지니어링 블로그는 램포트 논리 시계에 바탕한 하이브리드 논리 시계를 구현했고, 드라이버부터 데이터 노드까지 모든 참여자가 메시지마다 최신 시각을 싣는다고 설명합니다. mongo:8.0 실행에서 1시간 앞선 시각(i=7)을 받은 멤버는 다음 쓰기에 i=8, 그다음 연결의 쓰기에 i=9를 매겼습니다.",
      sourceLabel: "MongoDB Blog, Causal Guarantees Are Anything but Casual",
      sourceUrl:
        "https://www.mongodb.com/company/blog/engineering/casual-guarantees-anything-casual",
    },
    {
      title: "MongoDB: 벽시계보다 앞선 클러스터 시간의 한도",
      scenario:
        "벽시계보다 너무 앞선 클러스터 시간은 받아들이지 않습니다. MongoDB 8.0 소스는 받은 $clusterTime이 노드의 벽시계보다 maxAcceptableLogicalClockDriftSecs초 넘게 앞서면 거부하고, 기본값은 1년입니다. 매뉴얼은 이 값을 현재 클러스터 시간과의 차이로 설명하지만, mongo:8.0 실행에서 86400초로 두자 2일 앞선 $clusterTime이 벽시계와 너무 멀다는 오류로 거부됐습니다.",
      sourceLabel:
        "MongoDB r8.0.38 source: vector_clock_document.idl, maxAcceptableLogicalClockDriftSecs",
      sourceUrl:
        "https://github.com/mongodb/mongo/blob/r8.0.38/src/mongo/db/vector_clock_document.idl#L56-L67",
    },
    {
      title: "COPS: 램포트 시계로 매긴 버전 번호 (연구 시스템)",
      scenario:
        "모든 복제본이 같은 규칙으로 동시 쓰기 하나를 고릅니다. COPS의 버전 번호는 상위 비트가 램포트 시계, 하위 비트가 노드 ID이고, 기본 충돌 처리는 이 번호로 판정하는 마지막 쓰기 승리입니다. 인과 순서 자체는 쓰기에 실은 의존성 목록으로 지킵니다.",
      sourceLabel: "Lloyd et al., Don't Settle for Eventual (SOSP 2011)",
      sourceUrl: "https://www.cs.cmu.edu/~dga/papers/cops-sosp2011.pdf",
    },
  ],
  alternatives: [
    {
      name: "벡터 시계",
      slug: "vector-clock",
      reason:
        "두 사건이 동시였는지 가려야 할 때 씁니다. 노드마다 카운터를 하나씩 실어 타임스탬프가 커지는 대신, 비교만으로 인과 순서와 동시를 구별합니다.",
    },
    {
      name: "하이브리드 논리 시계",
      slug: "hybrid-logical-clock",
      reason:
        "타임스탬프가 실제 시각에 가까워야 할 때 씁니다. 물리 시각을 쓰다가, 물리 시각이 같거나 뒤처지면 램포트 시계처럼 카운터를 올립니다.",
    },
    {
      name: "인과적 일관성",
      slug: "causal-consistency",
      reason:
        "읽고 나서 한 쓰기가 원인보다 먼저 보이면 안 될 때 씁니다. 순서 번호만으로는 부족해, COPS처럼 의존성을 싣고 확인하는 저장소가 필요합니다.",
    },
  ],
};
