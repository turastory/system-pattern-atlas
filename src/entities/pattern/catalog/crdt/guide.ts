import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/crdt.tsv
// Riak KV와 Automerge 동작은 research/verify/crdt의 실제 실행 결과입니다 (Riak KV 2.2.3, @automerge/automerge 3.5.0).
export const guide: PatternGuide = {
  origin:
    "Shapiro, Preguiça, Baquero, Zawirski가 2011년 SSS 학회 논문 「Conflict-free Replicated Data Types」로 정리했습니다. Preguiça, Baquero, Shapiro의 백과사전 항목(2018)은 CRDT를 두 성질로 정의합니다. 어느 복제본이든 다른 복제본과 조율하지 않고 바꿀 수 있고, 같은 업데이트 집합을 받은 두 복제본은 결정적으로 같은 상태에 이릅니다. Gomes, Kleppmann 등(2017)은 이 보장을 강한 최종 일관성(SEC)이라 부르고, 같은 업데이트를 다른 순서로 받아도 상태가 같으며 충돌하는 업데이트가 자동으로 병합된다고 설명합니다.",
  whenToUse: [
    "여러 곳에서 조율 없이 받은 쓰기를 모두 남겨야 할 때. Redis Active-Active 문서는 두 지역에서 동시에 집합에 원소를 넣으면 마지막 쓰기 승리(LWW)로는 하나만 남는다고 설명합니다. CRDT 집합은 두 추가를 모두 남깁니다.",
    "증가와 감소처럼 순서를 바꿔도 결과가 같은 연산일 때. 백과사전 항목은 카운터의 증가와 감소가 교환 가능해 자연스럽게 수렴한다고 설명합니다. Redis Active-Active 예시에서 두 멤버가 INCRBY 7과 INCRBY 3을 하면 동기화 뒤 둘 다 10을 읽습니다.",
    "메시지가 사라지거나 중복되거나 순서가 바뀔 수 있을 때. Almeida 등은 상태 기반 CRDT가 병합의 교환, 결합, 멱등 법칙 덕분에 메시지 손실, 중복, 순서 바뀜, 일시적 분할에도 수렴한다고 설명합니다. 연산 기반 CRDT는 대신 모든 연산을 빠짐없이 전달해야 하고, 대부분 인과 순서 전달이 필요합니다.",
    "오프라인 편집이나 공동 편집 문서일 때. Automerge는 노드마다 문서 사본을 따로 바꾸고 나중에 합치게 합니다. 리스트와 텍스트의 동시 삽입과 삭제는 모두 보존하고, 같은 위치의 동시 삽입은 모든 노드에서 같은 순서로 놓습니다.",
  ],
  whenNotToUse: [
    "하나만 고르는 결정이나 전역 불변 조건이 필요할 때. 백과사전 항목은 경매에서 입찰은 조율 없이 모을 수 있지만, 경매를 닫고 낙찰자 하나를 고르려면 전역 합의가 필요하다고 설명합니다. 음수가 되면 안 되는 카운터는 복제본마다 허용 감소량을 나눠 주는 Bounded Counter처럼 따로 설계해야 합니다.",
    "같은 값을 통째로 덮어쓰는 동시 쓰기일 때. Automerge는 같은 객체의 같은 속성을 동시에 바꾸면 정해진 답이 없어 승자 하나를 고르고, 나머지 값은 getConflicts로만 보여 줍니다. research/verify/crdt 실행에서 일반 숫자 plainLikes를 두 번과 세 번 올리고 합치자 5가 아니라 3이 됐습니다.",
    "중앙 서버가 순서를 정할 수 있을 때. Figma는 서버가 최종 결정을 내리므로 진짜 CRDT를 쓰지 않는다고 밝혔습니다. 마지막 쓰기 승리 레지스터와 집합에서 착안했지만, 중앙 결정권자가 없는 시스템에 맞춘 CRDT의 성능과 메모리 오버헤드는 피했습니다.",
    "복제본이 아주 많거나 삭제가 잦아 메타데이터가 부담될 때. 백과사전 항목은 인과 추적 메타데이터가 흔히 복제본 수에 비례해 늘고, 수백 개를 넘으면 확장성을 제한할 수 있다고 설명합니다. Redis Active-Active는 지운 키를 묘비로 메모리에 남겼다가 모든 인스턴스가 삭제를 본 뒤에야 거둡니다.",
  ],
  cases: [
    {
      title: "Riak KV: 데이터 타입",
      scenario:
        "버킷 타입에 datatype을 지정하면 Riak이 CRDT로 병합합니다. 카운터는 PN-Counter라 모든 증가와 감소가 반영되고, 집합은 동시 추가와 삭제에서 추가가, 맵은 필드의 추가와 갱신이 이깁니다. 병합 논리는 riak_dt가 상태 기반으로 처리하고, 원소를 지우려면 먼저 읽어 받은 컨텍스트를 함께 보내야 합니다. Riak KV 2.2.3 단일 노드 실행에서 이전에 읽은 컨텍스트로 milk를 지우자, 그 사이 다른 클라이언트가 다시 넣은 milk는 남았습니다.",
      sourceLabel: "Riak KV 2.2.3 Docs: Data Types",
      sourceUrl: "https://docs.riak.com/riak/kv/2.2.3/learn/concepts/crdts/index.html",
    },
    {
      title: "Redis Software: Active-Active 데이터베이스",
      scenario:
        "여러 지역 클러스터가 같은 키에 쓰고 CRDT로 충돌을 풉니다. 애플리케이션은 기존 Redis 명령을 그대로 쓰고, INCR이나 INCRBY는 더해지는 성질대로 합쳐집니다. 대신 타입마다 메타데이터를 더 두고, 지운 키는 묘비로 남겼다가 모든 인스턴스가 삭제를 본 뒤 거둡니다.",
      sourceLabel: "Redis Docs: Develop applications with Active-Active databases",
      sourceUrl:
        "https://redis.io/docs/latest/operate/rs/databases/active-active/develop/develop-for-aa/",
    },
    {
      title: "SoundCloud Roshi: 스트림 인덱스",
      scenario:
        "타임스탬프 이벤트를 LWW-element-set CRDT로 저장했습니다. 원소의 가장 최근 연산이 추가면 집합에 있고, 삭제면 없습니다. 들어온 쓰기보다 기존 타임스탬프가 크면 아무것도 하지 않습니다. Go로 만든 상태 없는 계층이 Redis 위에서 동작했고, 첫 용도는 SoundCloud 스트림이었습니다. 저장소는 지금 보관 처리됐습니다.",
      sourceLabel: "GitHub: soundcloud/roshi",
      sourceUrl: "https://github.com/soundcloud/roshi",
    },
    {
      title: "Automerge: JSON 문서 CRDT",
      scenario:
        "같은 속성의 동시 대입만 승자 하나를 고릅니다. 리스트, 텍스트, 카운터의 동시 변경은 모두 반영합니다. 승자는 시계가 아니라 연산 ID(카운터, 액터 ID)로 정하고 모든 노드에서 같습니다. 문서는 ++로 숫자를 올리면 동시 증가가 충돌하므로 Counter 타입을 쓰라고 권합니다.",
      sourceLabel: "Automerge Docs: Conflicts",
      sourceUrl: "https://automerge.org/docs/reference/documents/conflicts/",
    },
  ],
  alternatives: [
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "CRDT가 수렴을 보장하는 일관성 모델입니다. 최종 일관성만으로는 동시 쓰기를 어떻게 합칠지 정하지 않아, Cassandra 같은 일부 시스템은 마지막 쓰기 승리로 한쪽을 버립니다.",
    },
    {
      name: "벡터 시계",
      slug: "vector-clock",
      reason:
        "동시 쓰기를 가려 형제로 남기고 합치기는 애플리케이션에 맡길 때 씁니다. 일부 CRDT 구현(최적화된 OR-Set 등)은 버전 벡터로 동시 추가와 삭제를 가립니다.",
    },
    {
      name: "인과적 일관성",
      slug: "causal-consistency",
      reason:
        "원인이 된 쓰기를 결과보다 먼저 보여야 할 때 함께 씁니다. 연산 기반 CRDT는 대부분 연산을 인과 순서로 전달받아야 수렴합니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "낙찰자 선정처럼 하나만 골라야 하는 결정에 씁니다. 대신 분할 중에는 일부 노드가 답하지 못합니다.",
    },
  ],
};
