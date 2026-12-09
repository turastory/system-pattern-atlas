import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/linearizability.tsv
// PostgreSQL과 etcd 동작은 research/verify/linearizability의 실제 실행 결과입니다 (postgres:17.12, etcd 3.6.6).
export const guide: PatternGuide = {
  origin:
    "Maurice Herlihy와 Jeannette Wing이 1990년 ACM TOPLAS 논문 「Linearizability: A Correctness Condition for Concurrent Objects」에서 정의했습니다(초판은 1987년 POPL). 동시에 실행되는 각 연산이 호출과 응답 사이 어느 한 순간에 즉시 일어난 것처럼 보이게 하는 조건입니다. 같은 논문은 이 성질이 지역적(local)이라 객체마다 선형화 가능하면 시스템 전체가 선형화 가능하다고 보였고, 트랜잭션을 연산 하나, 객체 하나로 제한한 엄격한 직렬화 가능성으로 볼 수 있다고 설명합니다. Gilbert와 Lynch가 CAP 정리에서 쓴 원자적 일관성도 같은 조건입니다.",
  whenToUse: [
    "다른 경로로 결과를 전해 들은 사람이 바로 읽을 때. Martin Kleppmann은 Alice가 월드컵 결승 결과를 보고 Bob에게 말해 줬는데, Bob의 새로고침이 뒤처진 복제본으로 가 경기가 아직 진행 중이라고 받는 예를 듭니다. B가 A가 끝난 뒤 시작했는데 A가 본 상태보다 옛 상태를 보면 선형화 가능성 위반입니다.",
    "제품이 읽기마다 강도를 고르게 해 줄 때. etcd는 키-값 연산을 기본으로 선형화하고, 읽기에 serializable을 고르면 과반 확인 없이 옛 값을 줄 수 있습니다. MongoDB는 read concern linearizable을 primary의 문서 하나 읽기에 줍니다.",
    "분할 중에 일부 노드가 답하지 못해도 될 때. Jepsen은 선형화 가능성이 완전히도, sticky하게도 가용할 수 없고 분할 중에는 일부나 모든 노드가 진행하지 못한다고 정리합니다. etcd 3.6.6으로 기록한 실행에서 분리된 멤버의 선형화 읽기는 --command-timeout=3s 제한까지 답하지 못했습니다.",
  ],
  whenNotToUse: [
    "분할 중에도 모든 노드가 읽기와 쓰기에 답해야 할 때. Gilbert와 Lynch는 통신이 끊길 수 있는 네트워크에서 원자적 읽기/쓰기 메모리와 모든 요청에 대한 응답을 함께 보장할 수 없다고 정리합니다. 인과적 일관성은 클라이언트가 같은 서버에 붙어 있는 한 분할 중에도 가용합니다.",
    "여러 객체를 묶은 트랜잭션의 순서가 필요할 때. 선형화 가능성은 객체 하나의 모델입니다. 여러 객체에 걸친 실시간 순서는 엄격한 직렬화 가능성이 필요하고, 직렬화 가능성만으로는 실시간 순서를 보장하지 않습니다.",
    "복제 지연 동안 옛 값을 보여 줘도 되는 읽기일 때. 선형화를 위해 기다리는 비용을 내지 않아도 됩니다. etcd 문서는 serializable 읽기가 합의를 거치지 않아 지연이 낮고 처리량이 높다고 설명합니다.",
  ],
  cases: [
    {
      title: "Jepsen: etcd 3.4.3",
      scenario:
        "기본 키-값 연산에서 엄격한 직렬화 가능성 위반을 찾지 못했습니다. 2020년 Jepsen은 분할, 크래시, 프로세스 정지, 시계 어긋남, 멤버 변경을 넣고 etcd 3.4.3을 시험했습니다. Jepsen은 키-값 연산이 기본으로 엄격한 직렬화 가능하다고 판단했고, serializable 플래그를 준 읽기는 옛 커밋 상태를 읽을 수 있었습니다. 같은 분석에서 etcd 잠금은 상호 배제를 보장하지 않았습니다.",
      sourceLabel: "Jepsen: etcd 3.4.3 (2020)",
      sourceUrl: "https://jepsen.io/analyses/etcd-3.4.3",
    },
    {
      title: "Jepsen: etcd와 Consul의 리더 로컬 읽기 (2014)",
      scenario:
        "자신을 리더로 여기는 노드가 로컬 상태로 답해 옛 값을 읽었습니다. 2014년 Kyle Kingsbury는 etcd의 레지스터가 선형화 가능하지 않다고 보고했습니다. 일관된 읽기가 자신을 리더로 여기는 노드의 로컬 상태를 그대로 돌려줬기 때문이고, Consul의 일관된 읽기도 같았습니다. 그는 리더 권한을 왕복으로 확인하는 읽기를 제안했습니다.",
      sourceLabel: "aphyr.com: Jepsen: etcd and Consul (2014)",
      sourceUrl: "https://aphyr.com/posts/316-jepsen-etcd-and-consul",
    },
    {
      title: "MongoDB: read concern linearizable",
      scenario:
        "primary의 문서 하나 읽기를 선형화합니다. 읽기 시작 전에 끝난 과반 확인 쓰기를 모두 반영하고, 읽는 primary가 과반 쓰기를 확인할 수 있는지 secondary와 확인합니다. 문서 하나를 고유하게 고르는 필터에만 보장이 적용되고, 과반이 없으면 막힐 수 있어 maxTimeMS를 함께 쓰라고 합니다. majority나 local보다 크게 느릴 수 있습니다.",
      sourceLabel: "MongoDB Manual: Read Concern",
      sourceUrl: "https://www.mongodb.com/docs/manual/reference/read-concern/",
    },
    {
      title: "Google Spanner: 외부 일관성",
      scenario:
        "여러 객체 트랜잭션에 실시간 순서를 줍니다. Spanner 문서는 외부 일관성을 트랜잭션이 하나씩 실행된 것처럼 보이고, 그 순서가 커밋을 관찰할 수 있는 순서와 맞는 성질로 설명합니다. 선형화 가능성은 객체 하나의 읽기나 쓰기에 대한 특수한 경우이고, 외부 일관성은 직렬화 가능성보다 엄격합니다. TrueTime으로 단조 증가하는 타임스탬프를 만들어 씁니다.",
      sourceLabel: "Spanner docs: TrueTime and external consistency",
      sourceUrl: "https://docs.cloud.google.com/spanner/docs/true-time-external-consistency",
    },
  ],
  alternatives: [
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "옛 값을 잠시 읽어도 될 때 씁니다. 새 쓰기가 멈추면 결국 같아진다는 보장뿐이라, 기다리지 않고 가까운 복제본이 답합니다. 일관성 모델의 가장 약한 끝이고, 선형화 가능성은 가장 강한 끝입니다.",
    },
    {
      name: "인과적 일관성",
      slug: "causal-consistency",
      reason:
        "원인이 된 쓰기만 결과보다 먼저 보이면 될 때 씁니다. 분할 중에도 같은 서버에 붙은 클라이언트에게 답할 수 있지만, 동시 연산의 순서는 정하지 않습니다.",
    },
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "직렬화 가능성은 실시간 순서를 요구하지 않습니다. 트랜잭션 묶음이 하나씩 실행된 것과 같은 결과만 요구합니다. 선형화 가능성은 객체 하나의 연산을 실시간 순서로 정하므로 둘을 자주 혼동합니다. 둘을 합친 것이 엄격한 직렬화 가능성입니다.",
    },
    {
      name: "자기 쓰기 읽기",
      slug: "read-your-writes",
      reason:
        "같은 클라이언트가 자기 쓰기만 보면 될 때 씁니다. 다른 클라이언트의 쓰기는 보장 범위 밖이라 선형화 가능성보다 약합니다.",
    },
    {
      name: "CAP 정리",
      slug: "cap-theorem",
      reason:
        "CAP의 일관성(C)은 선형화 가능성을 뜻합니다. 분할 중에는 선형화 가능성과 모든 요청에 대한 응답을 함께 보장할 수 없습니다.",
    },
  ],
};
