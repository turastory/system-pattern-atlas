import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/quorum.tsv
// Cassandra와 etcd 동작은 research/verify/quorum의 실제 실행 결과입니다
// (cassandra:5.0의 Cassandra 5.0.9, quay.io/coreos/etcd:v3.6.6).
export const guide: PatternGuide = {
  whenToUse: [
    "복제본 여러 개에 읽고 쓰는 저장소의 일관성 수준을 고를 때. Cassandra 문서는 복제본 집합이 겹치게 쓰기와 읽기 수준을 고르면 확인된 쓰기가 이어지는 읽기에 보인다고 설명합니다. 기록한 실행에서 QUORUM으로 쓴 값을 ONE으로 읽자 옛 값이 돌아왔습니다.",
    "합의 클러스터의 멤버 수를 정할 때. etcd 문서는 홀수 개 멤버를 권하고, 대개 7개를 넘기지 말라고 합니다. 기록한 etcd 실행에서 멤버 4개는 3개처럼 1개의 장애만 견뎠고, 둘씩 나뉘자 양쪽 모두 쓰기를 받지 못했습니다.",
    "노드 장애 중에도 쓰기를 받아야 할 때. Dynamo는 느슨한 쿼럼과 hinted handoff로 일시적인 노드나 네트워크 장애 때문에 읽기와 쓰기가 실패하지 않게 합니다. 기록한 Cassandra 실행에서 ANY 쓰기는 유일한 복제본이 멈춘 동안에도 성공했지만, 복제본이 돌아오기 전까지 읽을 수 없었습니다.",
  ],
  whenNotToUse: [
    "선형화 가능한 읽기나 compare-and-set이 필요할 때. 쓰기를 과반으로 커밋해도 읽기가 쿼럼을 거치지 않으면 옛 값을 볼 수 있습니다. 기록한 etcd 실행에서 끊긴 멤버의 serializable 읽기가 옛 값을 돌려줬습니다. Cassandra는 compare-and-set을 Paxos 기반 lightweight transaction으로 따로 제공합니다.",
    "노드가 거짓 응답을 보낼 수 있을 때. Raft 논문은 실용적인 합의 알고리즘이 비잔틴이 아닌 조건에서 안전성을 보장하고, 서버는 멈추는 방식으로 장애가 난다고 가정한다고 설명합니다.",
  ],
  cases: [
    {
      title: "Amazon Dynamo 장바구니",
      scenario:
        "장바구니 서비스는 장애 중에도 늘 쓰고 읽을 수 있어야 했습니다. 디스크나 네트워크, 데이터센터에 장애가 나도 마찬가지였습니다. Dynamo는 엄격한 쿼럼 대신 느슨한 쿼럼과 hinted handoff를 썼고, 여러 인스턴스가 쓰던 흔한 (N, R, W) 설정은 (3, 2, 2)였습니다.",
      sourceLabel: "DeCandia et al., Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)",
      sourceUrl: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    },
    {
      title: "Elasticsearch 투표 구성",
      scenario:
        "Elasticsearch는 투표 구성의 크기를 홀수로 맞춥니다. 마스터 후보 노드가 짝수이면 그중 하나를 투표 구성에서 뺍니다. 클러스터가 같은 크기로 둘로 나뉘어도 한쪽이 투표 구성의 과반을 가져 계속 동작합니다.",
      sourceLabel: "Elastic Docs: Voting configurations",
      sourceUrl:
        "https://www.elastic.co/docs/deploy-manage/distributed-architecture/discovery-cluster-formation/modules-discovery-voting",
    },
    {
      title: "etcd 클러스터 크기",
      scenario:
        "etcd는 멤버 과반이 있어야 동작합니다. 문서는 클러스터 크기별 과반과 장애 허용 수를 표로 제시합니다. 4개는 3개와, 6개는 5개와 견디는 장애 수가 같아 홀수 개 멤버를 권합니다.",
      sourceLabel: "etcd v3.6 FAQ",
      sourceUrl: "https://etcd.io/docs/v3.6/faq/",
    },
  ],
  alternatives: [
    {
      name: "스플릿 브레인",
      slug: "split-brain",
      reason:
        "과반 쿼럼이 막는 장애입니다. 갈라진 두 무리 중 과반이 있는 쪽만 결정을 내리므로 양쪽이 동시에 쓰기를 확정하지 못합니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "쿼럼보다 강한 보장입니다. etcd는 기본으로 선형화 가능한 읽기를 하고, 이 요청은 Raft 합의를 거칩니다.",
    },
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "느슨한 쿼럼이나 W + R <= N 설정이 주는 보장입니다. Dynamo는 모든 업데이트가 결국 모든 복제본에 닿는 최종 일관성 저장소로 설계됐습니다.",
    },
    {
      name: "래프트",
      slug: "raft",
      reason:
        "과반 쿼럼으로 로그를 커밋하는 합의 알고리즘입니다. 리더는 현재 term의 항목이 과반 서버에 저장되면 커밋된 것으로 봅니다.",
    },
    {
      name: "팍소스",
      slug: "paxos",
      reason:
        "과반 수락자가 같은 제안을 받아들여야 값이 선택됩니다. 어떤 두 과반도 수락자 하나를 함께 가진다는 점으로 값이 하나만 선택되게 합니다.",
    },
  ],
};
