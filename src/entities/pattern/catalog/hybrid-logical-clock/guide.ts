import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/hybrid-logical-clock.tsv
// CockroachDB 동작은 research/verify/hybrid-logical-clock의 실제 실행 결과입니다 (v25.4.22).
export const guide: PatternGuide = {
  origin:
    'Kulkarni, Demirbas 등이 2014년 기술 보고서 "Logical Physical Clocks and Consistent Snapshots in Globally Distributed Databases"에서 제안했습니다. 1978년 램포트의 논리 시계는 인과 순서를 지키지만 물리 시각과 관계가 없고, NTP로 맞춘 물리 시계는 오차 때문에 사건 순서를 거꾸로 매길 수 있습니다. 논문이 제안한 하이브리드 논리 시계(HLC)는 논리 시계와 물리 시계의 장점을 합칩니다.',
  whenToUse: [
    "물리 시각에 가까우면서 인과 순서도 지키는 타임스탬프가 필요할 때. HLC 논문은 e가 f보다 먼저 일어났으면 (l, c)도 e가 작다고 증명합니다. 같은 논문에서 l은 노드의 물리 시계보다 작지 않고, 시계 동기화 오차 ε보다 더 앞서지 않습니다.",
    "다중 버전 저장소에서 특정 시점의 스냅숏을 읽어야 할 때. HLC 논문은 l이 NTP 시각에 가까워 분산 키값 저장소와 DB의 스냅숏 읽기에 물리 시계 대신 쓸 수 있다고 설명합니다. CockroachDB 실행에서 AS OF SYSTEM TIME에 HLC 타임스탬프를 넘기자 그 시점의 값이 나왔습니다.",
    "원자 시계나 GPS 없이 NTP 수준으로만 시계를 맞출 때. HLC 논문은 TrueTime이 특수 하드웨어와 전용 동기화 프로토콜을 요구해 퍼블릭 클라우드에서 빌린 노드로는 쓰기 어렵다고 지적합니다. HLC는 물리 시계를 읽기만 하고 고치지 않으며, 64비트 NTP 타임스탬프 형식에도 들어갑니다.",
  ],
  whenNotToUse: [
    "두 사건이 동시인지 가려야 할 때. HLC는 앞선 사건이 작은 값을 받는다는 한 방향만 보장합니다. 값이 작다고 원인이라는 뜻은 아니어서, 동시 쓰기를 찾으려면 노드마다 카운터를 두는 벡터 시계가 필요합니다.",
    "시계 오차의 상한을 지킬 수 없을 때. |l - pt| ≤ ε 경계는 모든 시계가 ε 안에서 맞는다는 가정에서 나옵니다. CockroachDB 문서는 설정한 최대 오차를 넘으면 인과 관계가 있는 트랜잭션 사이에서 단일 키 선형화 가능성이 깨질 수 있다고 경고합니다.",
    "외부에서 본 실시간 순서까지 약속해야 할 때. CockroachDB 블로그는 TrueTime을 쓰는 Spanner가 선형화 가능성을 주는 반면 CockroachDB는 직렬화 가능성까지만 주장한다고 설명합니다. 같은 글은 어느 시스템이든 최대 시계 오차만큼 기다리면 선형화 가능성을 얻을 수 있다고 덧붙입니다.",
  ],
  cases: [
    {
      title: "CockroachDB: HLC로 트랜잭션 타임스탬프 매기기",
      scenario:
        "노드가 HLC로 트랜잭션 타임스탬프를 정하고 메시지마다 실어 보냅니다. 타임스탬프는 벽시계에 가까운 물리 성분과 논리 성분으로 이뤄지고, 받은 노드는 보낸 쪽 타임스탬프로 자기 HLC를 갱신합니다. 다른 노드 절반 이상과 시계가 최대 허용 오차의 80% 넘게 어긋난 노드는 즉시 종료합니다.",
      sourceLabel: "CockroachDB Docs: Transaction Layer",
      sourceUrl: "https://docs.cockroachlabs.com/docs/v25.4/architecture/transaction-layer",
    },
    {
      title: "CockroachDB: 불확실성 구간 안의 값을 만나면 다시 읽기",
      scenario:
        "읽기 시각보다 조금 뒤의 값이 실제로는 먼저 쓰였을 수 있어 다시 읽습니다. CockroachDB는 트랜잭션 타임스탬프부터 최대 시계 오차를 더한 시각까지를 불확실성 구간으로 둡니다. 이 구간 안의 값을 만나면 타임스탬프를 그 값 바로 뒤로 올리고 다시 시작합니다(uncertainty restart).",
      sourceLabel: "Cockroach Labs Blog: Living Without Atomic Clocks",
      sourceUrl: "https://www.cockroachlabs.com/blog/living-without-atomic-clocks/",
    },
    {
      title: "YugabyteDB: 하이브리드 타임으로 읽기 시점 정하기",
      scenario:
        "노드 사이 RPC마다 HLC 값을 주고받아 낮은 쪽이 높은 쪽으로 맞춥니다. YugabyteDB의 HLC는 리눅스 CLOCK_REALTIME으로 시작하는 물리 성분과, 같은 물리 시각 안의 순서를 정하는 논리 성분으로 이뤄집니다. 같은 HLC로 읽기 시점을 정해 어떤 변경이 보일지 가립니다.",
      sourceLabel: "YugabyteDB Docs: Fundamentals of Distributed Transactions",
      sourceUrl:
        "https://docs.yugabyte.com/stable/architecture/transactions/transactions-overview/",
    },
  ],
  alternatives: [
    {
      name: "램포트 시계",
      slug: "lamport-clock",
      reason:
        "물리 시각 없이 인과 순서만 필요할 때 씁니다. 사건마다 카운터를 올리고 받은 값보다 크게 맞추면 되지만, 값으로 특정 시각의 사건을 고를 수는 없습니다.",
    },
    {
      name: "벡터 시계",
      slug: "vector-clock",
      reason:
        "두 사건이 동시인지 가려야 할 때 씁니다. 노드마다 카운터를 두므로 타임스탬프 크기가 노드 수에 비례합니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "모든 연산을 실시간 순서로 세워야 할 때 목표로 삼는 모델입니다. HLC만으로는 얻지 못하고, Spanner처럼 시계 오차 상한만큼 기다리는 방식이 필요합니다.",
    },
  ],
};
