import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/causal-consistency.tsv
// MongoDB 동작은 research/verify/causal-consistency의 실제 실행 결과입니다 (mongo:8.0, 8.0.38).
export const guide: PatternGuide = {
  origin:
    "Jepsen에 따르면 인과 메모리는 Ahamad, Neiger, Burns 등이 1993년 논문에서 멀티프로세서 메모리 모델로 형식화했습니다. 인과 관계가 있는 연산은 모든 프로세스에서 같은 순서로 보여야 하고, 동시 연산의 순서는 정하지 않습니다. 2011년 COPS 논문(Lloyd 등)은 여기에 수렴하는 충돌 처리를 더한 causal+를 정의하고, 가용성, 낮은 지연, 분할 내성, 확장성을 함께 원하는 시스템에서 얻을 수 있는 가장 강한 모델로 제시했습니다. Jepsen은 Mahajan, Alvisi, Dahlin이 항상 가용하고 단방향 수렴하는 시스템에서 가장 강하다고 증명한 모델로 실시간 인과(Real-Time Causal)를 듭니다.",
  whenToUse: [
    "읽은 내용에 답하는 쓰기가 있을 때. 답글은 질문을, 앨범의 사진 참조는 사진을 먼저 보여야 합니다. COPS 논문은 인과적 일관성에서는 참조만 있고 사진은 없는 상태를 볼 수 없다고 설명합니다.",
    "분할 중에도 같은 서버에서 계속 읽고 써야 할 때. Jepsen은 인과적 일관성이 sticky 가용하다고 정리합니다. 클라이언트가 같은 서버에 붙어 있으면 분할 중에도 답을 받습니다.",
    "사용자가 여러 복제본을 오가며 앞선 연산 이후 상태를 봐야 할 때. MongoDB의 인과적 세션은 자기 쓰기 읽기, 단조 읽기, 단조 쓰기, 쓰기 뒤 읽기를 보장합니다. mongo:8.0 실행에서 db.fsyncLock()으로 멈춰 뒤처지게 한 멤버의 세션 읽기는 풀릴 때까지 기다렸습니다.",
  ],
  whenNotToUse: [
    "동시 쓰기 사이에도 하나의 순서가 필요할 때. 인과적 일관성은 동시 연산의 순서를 정하지 않아, 충돌 처리 없이는 복제본이 영원히 갈라질 수 있습니다. 모든 연산을 실시간 순서로 세워야 하면 선형화 가능성이 필요합니다.",
    "저장소 밖의 경로로 결과를 전해 들은 사람이 읽을 때. COPS의 모델은 스레드끼리 저장소를 거쳐서만 소통한다고 가정합니다. 전화나 메시지로 전해 들은 쓰기는 세션의 의존성에 들어가지 않습니다.",
    "MongoDB에서 w: 1이나 read concern local로 읽고 쓸 때. MongoDB 문서는 이 조합의 인과적 세션이 인과적 일관성을 보장하지 못한다고 설명합니다. 네 보장이 장애 중에도 지켜지려면 read concern과 write concern이 모두 majority여야 합니다.",
  ],
  cases: [
    {
      title: "COPS: 의존성 확인으로 지역 간 복제 (연구 시스템)",
      scenario:
        "원격 클러스터가 의존성이 채워질 때까지 쓰기를 미룹니다. COPS 클라이언트 라이브러리는 세션의 컨텍스트로 쓰기의 의존성을 만들고, 다른 데이터센터의 노드는 그 의존성이 로컬 클러스터에 반영된 뒤 쓰기를 커밋합니다. 가장 가까운 의존성만 확인해 비용을 줄이고, 기본으로 램포트 타임스탬프에 따른 마지막 쓰기 승리를 씁니다.",
      sourceLabel: "Lloyd et al., Don't Settle for Eventual (SOSP 2011)",
      sourceUrl: "https://www.cs.cmu.edu/~dga/papers/cops-sosp2011.pdf",
    },
    {
      title: "MongoDB: 인과적 세션의 read/write concern",
      scenario:
        "majority로 읽고 써야 장애 중에도 네 보장이 지켜집니다. 두 멤버가 잠시 서로 primary라고 믿는 분할에서도 majority 쓰기는 한 primary만 끝낼 수 있습니다. read concern local과 w: 1 조합은 어떤 상황에서는 네 보장을 지키지만 모든 상황에서 지키지는 않습니다.",
      sourceLabel: "MongoDB Manual: Causal Consistency and Read and Write Concerns",
      sourceUrl: "https://www.mongodb.com/docs/manual/core/causal-consistency-read-write-concerns/",
    },
    {
      title: "Jepsen: MongoDB 인과적 세션의 기본 설정",
      scenario:
        "MongoDB 3.6.4 기본 설정은 인과적 일관성을 지키지 않았습니다. Jepsen의 MongoDB 3.6.4 분석은 인과적 일관성을 얻으려면 write concern과 read concern을 모두 majority 이상으로 지정해야 한다고 보고했습니다. MongoDB는 이를 설계대로라고 닫고, 약한 concern이 주는 성질을 표로 문서에 더했습니다.",
      sourceLabel: "Jepsen: MongoDB 4.2.6 (2020)",
      sourceUrl: "https://jepsen.io/analyses/mongodb-4.2.6",
    },
    {
      title: "PostgreSQL: remote_apply로 읽기 나누기 (문서 예시)",
      scenario:
        "커밋이 standby에 보인 뒤 돌아와 읽기를 standby로 보냅니다. synchronous_commit을 remote_apply로 두면 각 커밋은 동기 standby가 그 트랜잭션을 재생해 쿼리에 보이게 됐다고 알릴 때까지 기다립니다. PostgreSQL 문서는 이 설정이 단순한 경우 인과적 일관성을 지키며 부하를 나누게 해 준다고 설명합니다.",
      sourceLabel: "PostgreSQL 17 Docs: Synchronous Replication",
      sourceUrl: "https://www.postgresql.org/docs/17/warm-standby.html#SYNCHRONOUS-REPLICATION",
    },
  ],
  alternatives: [
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "인과 순서도 필요 없고 결국 같아지기만 하면 될 때 씁니다. 의존성을 싣거나 쓰기를 보류하지 않지만, 답글이 질문보다 먼저 보일 수 있습니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "동시 연산까지 실시간 순서로 세워야 할 때 씁니다. 대신 분할 중에는 일부 노드가 답하지 못합니다.",
    },
    {
      name: "자기 쓰기 읽기",
      slug: "read-your-writes",
      reason:
        "한 클라이언트가 자기 쓰기만 보면 될 때 씁니다. 인과적 일관성이 주는 세션 보장 가운데 하나입니다.",
    },
    {
      name: "벡터 시계",
      slug: "vector-clock",
      reason:
        "쓰기 사이 인과 관계를 추적하는 방법입니다. 노드마다 카운터를 둬 두 사건이 인과 순서인지 동시인지 가립니다.",
    },
    {
      name: "CRDT",
      slug: "crdt",
      reason:
        "동시 쓰기를 버리지 않고 합쳐야 할 때 씁니다. 마지막 쓰기 승리 대신 적용 순서와 관계없이 같은 값으로 수렴하는 자료 구조를 씁니다.",
    },
  ],
};
