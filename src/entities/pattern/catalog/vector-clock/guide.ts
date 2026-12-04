import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/vector-clock.tsv
// Riak 동작은 research/verify/vector-clock의 실제 실행 결과입니다 (basho/riak-kv, Riak KV 2.2.3).
export const guide: PatternGuide = {
  origin:
    "Friedemann Mattern(1988년 워크숍 발표)과 Colin Fidge(1988년)가 서로 독립적으로 제안했습니다. 사건마다 노드 수만큼의 카운터 벡터를 붙이고, 메시지를 받으면 항목별 최댓값을 취한 뒤 자기 항목을 올립니다. Mattern은 두 벡터를 비교하면 두 사건이 인과 순서인지 동시인지 정확히 가려진다는 것을 보였습니다. 그보다 앞서 Parker 등(1983)은 파일 사본마다 버전 벡터를 붙여, 분할 중 서로 다른 사이트에서 고친 사본을 찾아냈습니다.",
  whenToUse: [
    "동시 쓰기를 버리지 않고 찾아내야 할 때. Dynamo는 객체의 버전마다 (노드, 카운터) 쌍 목록인 벡터 시계를 붙입니다. 한 시계의 카운터가 다른 시계의 모든 노드에서 작거나 같으면 조상이라 버리고, 아니면 충돌로 보고 조정합니다.",
    "쓰기를 하나도 잃으면 안 되고 나중에 합칠 수 있을 때. Dynamo의 장바구니는 갈라진 버전을 클라이언트가 합쳐, 장바구니 담기가 사라지지 않게 합니다. 대신 지운 물건이 다시 나타날 수 있습니다.",
    "여러 복제본이 각자 쓰기를 받아야 할 때. Riak은 allow_mult를 true로 두면 동시 쓰기마다 형제(sibling)를 만들고 읽기에 여러 값을 돌려줍니다. Riak 문서는 allow_mult를 항상 true로 두기를 권합니다.",
  ],
  whenNotToUse: [
    "값마다 마지막 쓰기만 남겨도 될 때. Cassandra는 열마다 변경 타임스탬프를 붙여 마지막 쓰기 승리로 정리합니다. 대신 정확성이 노드 시계에 달려 있어 NTP 같은 시각 동기화가 필요합니다.",
    "애플리케이션이 형제를 합칠 수 없을 때. 형제를 정리하지 않으면 객체에 형제가 계속 쌓입니다. Riak 문서는 이를 sibling explosion이라 부르고, 극단적으로는 거대한 객체를 읽다가 노드 전체가 멈출 수 있다고 경고합니다.",
    "쓰기를 처리하는 노드가 많고 자주 바뀔 때. 벡터는 쓰기를 처리한 노드마다 항목이 늘어납니다. Dynamo는 항목이 임계값(예: 10)에 이르면 가장 오래된 쌍을 지우고, 그러면 후손 관계를 정확히 알 수 없다고 밝힙니다.",
  ],
  cases: [
    {
      title: "Amazon Dynamo: 장바구니 버전 관리",
      scenario:
        "갈라진 장바구니 버전을 클라이언트가 합칩니다. Dynamo는 수정 결과마다 새 버전을 만들고 벡터 시계로 버전 사이 인과를 기록합니다. 쓰기는 앞서 읽은 컨텍스트를 실어 어느 버전을 고치는지 밝힙니다. 24시간 동안 장바구니 서비스 요청의 99.94%는 버전을 정확히 하나만 받았습니다.",
      sourceLabel: "DeCandia et al., Dynamo (SOSP 2007)",
      sourceUrl: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    },
    {
      title: "Riak KV: 형제와 인과 컨텍스트",
      scenario:
        "동시 쓰기를 형제로 남기고 읽은 쪽이 정리합니다. Riak은 객체마다 벡터 시계를 붙이고, 읽어서 받은 컨텍스트를 갱신에 다시 실어 보내게 합니다. Riak KV 2.2.3 실행에서 같은 시계를 실은 두 쓰기 뒤 GET은 300으로 두 값을 돌려줬고, 그 시계로 합친 값을 쓰자 한 값이 됐습니다.",
      sourceLabel: "Riak KV 2.2.3 Docs: Causal Context",
      sourceUrl: "https://docs.riak.com/riak/kv/2.2.3/learn/concepts/causal-context/index.html",
    },
    {
      title: "Riak KV: allow_mult를 끈 버킷의 타임스탬프 정리",
      scenario:
        "형제를 끄면 동시 쓰기 하나가 사라집니다. Riak 문서는 allow_mult와 last_write_wins가 모두 false면 타임스탬프로 충돌을 정리하고, 타임스탬프에는 늘 데이터 손실 위험이 있다고 설명합니다. Riak KV 2.2.3 실행에서 allow_mult가 false인 버킷 타입의 GET은 milk,bread 하나만 돌려줬습니다.",
      sourceLabel: "Riak KV 2.2.3 Docs: Conflict Resolution",
      sourceUrl:
        "https://docs.riak.com/riak/kv/2.2.3/developing/usage/conflict-resolution/index.html",
    },
    {
      title: "Apache Cassandra: 벡터 시계 대신 타임스탬프",
      scenario:
        "열마다 마지막 쓰기만 남깁니다. Cassandra 문서는 Dynamo 논문의 벡터 시계 대신 모든 변경에 타임스탬프를 붙이는 더 단순한 마지막 쓰기 승리 모델을 쓴다고 설명합니다. 정확성이 노드 시계에 달려 있어 NTP 같은 시각 동기화를 돌리라고 권합니다.",
      sourceLabel: "Apache Cassandra Docs: Dynamo",
      sourceUrl: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html",
    },
  ],
  alternatives: [
    {
      name: "램포트 시계",
      slug: "lamport-clock",
      reason:
        "모든 사건을 한 줄로 세우기만 하면 될 때 씁니다. 카운터 하나라 작지만, 카운터가 작다고 먼저 일어난 것은 아니어서 동시 쓰기를 가려내지 못합니다.",
    },
    {
      name: "CRDT",
      slug: "crdt",
      reason:
        "형제를 애플리케이션이 합치지 않고 자동으로 합쳐야 할 때 씁니다. 어느 순서로 합쳐도 같은 결과가 나오는 자료 구조를 쓰고, 일부 CRDT는 안에서 벡터 시계를 씁니다.",
    },
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "복제본이 결국 같아지기만 하면 될 때 씁니다. Cassandra처럼 타임스탬프로 마지막 쓰기만 남기면 벡터를 싣지 않지만, 동시 쓰기 하나는 버려집니다.",
    },
  ],
};
