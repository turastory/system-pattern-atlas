import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/eventual-consistency.tsv
// application.conf는 research/verify/eventual-consistency가 Apache Cassandra Java driver 4.19.4로 확인합니다.
export const guide: PatternGuide = {
  origin:
    "Werner Vogels가 「Eventually Consistent」(ACM Queue 2008년 10월, Communications of the ACM 2009년 1월 재수록)에서 정리한 정의가 널리 쓰입니다. 객체에 새 쓰기가 없으면 결국 모든 접근이 마지막으로 쓴 값을 돌려준다는 정의입니다. 쓰기부터 모든 관찰자가 새 값을 보장받기까지를 불일치 구간(inconsistency window)이라고 부릅니다. Bailis와 Ghodsi는 2013년 ACM Queue 글에서 이 보장이 언젠가 좋은 일이 일어난다는 활성(liveness) 속성일 뿐이고, 그 전에 무엇을 읽을지는 막지 않는다고 설명합니다.",
  whenToUse: [
    "옛 값을 잠시 보여 줘도 되는 읽기에 씁니다. Bailis와 Ghodsi는 상태 글이 팔로어에게 몇 초 늦게 퍼져도 사용자가 거의 알아채지 못한다고 봅니다. Azure Cosmos DB 문서는 리트윗 수, 좋아요 수, 스레드 없는 댓글처럼 순서 보장이 필요 없는 값을 예로 듭니다.",
    "지연과 가용성이 최신성보다 중요할 때 고릅니다. 다른 서버와 연결이 끊겨도 답할 수 있는 서버는, 연결이 있을 때도 다른 서버를 기다리지 않고 답할 수 있습니다. Bailis와 Ghodsi가 측정한 LinkedIn 저장소는 최종 일관성 설정이 강한 일관성 설정보다 99.9번째 백분위에서 16.5%, SSD에서 59.5% 빨랐습니다.",
    "제품은 읽기마다 강도를 고르게 해 줍니다. DynamoDB는 기본이 최종 일관성 읽기이고, ConsistentRead를 true로 주면 그 전에 성공한 모든 쓰기를 반영한 값을 돌려줍니다. Cassandra는 요청마다 ONE, QUORUM, ALL 같은 일관성 수준으로 몇 개의 복제본이 답해야 하는지 정합니다.",
    "얼마나 늦는지는 재서 판단합니다. Bailis와 Ghodsi의 PBS(Probabilistically Bounded Staleness)는 '쓰기 100ms 뒤 읽기의 99.9%가 최신 값을 돌려준다' 같은 수치를 냅니다. LinkedIn 저장소는 99.9%가 13.6ms 안에 일치했고, Yammer는 99.9% 불일치 구간이 202ms였습니다. Cosmos DB는 PBS 지표를 포털에서 보여 줍니다.",
  ],
  whenNotToUse: [
    "방금 읽은 값으로 결정하는 쓰기에는 맞지 않습니다. Bailis와 Ghodsi는 가용성을 지키는 약한 일관성 시스템이 'ID 50 계좌가 없으면 만든다' 같은 유일성 조건을 지킬 수 없고, 임의 읽기와 쓰기에서는 '잔액은 음수가 아니다' 같은 조건도 지킬 수 없다고 정리합니다. Cassandra에서는 IF 조건을 붙인 경량 트랜잭션(Paxos)을 쓰고, 그 키에는 일반 쓰기와 섞지 않습니다.",
    "사용자가 방금 쓴 값을 바로 봐야 하는 화면에는 그대로 쓰지 않습니다. 쓰기 확인을 받은 직후의 읽기가 아직 쓰기를 받지 않은 복제본으로 가면 자기 쓰기를 못 봅니다. 이 시뮬레이션에서 ONE으로 쓰고 ONE으로 읽으면 작성자가 확인 100ms 뒤 r3에서 v0을 읽습니다. 쓰기를 QUORUM으로 올려도 읽기가 ONE이면 같습니다.",
    "모든 읽기가 완료된 마지막 쓰기를 봐야 하면 선형화 가능성이 필요합니다. Herlihy와 Wing(1990)은 각 연산이 호출과 응답 사이 한 순간에 즉시 일어난 것처럼 보이는 성질로 정의했습니다. Jepsen은 A가 끝난 뒤 B가 시작하면 B가 A 뒤에 일어난 것으로 보여야 한다는 실시간 조건을 강조하고, 이 모델은 분할 중에 일부 노드가 진행할 수 없다고 설명합니다. 선형화 가능한 저장소는 최종 일관성도 만족하지만 반대는 아닙니다.",
  ],
  tradeoffs: [
    "최종 일관성은 수렴만 약속하고 그 전 값은 약속하지 않습니다. 수렴 전에는 옛 값(stale read), 한 번 본 값보다 옛 값(단조 읽기 위반), 자기가 쓴 값이 없는 결과(자기 쓰기 읽기 위반)를 볼 수 있습니다. 이 시뮬레이션에서 복제 지연 600ms, ONE/ONE이면 읽기 26번 중 9번이 확인된 쓰기보다 옛 값이고 2번은 뒤로 갑니다.",
    "일관성 수준은 무엇을 보는지를 바꾸고, 복제 메시지 속도는 바꾸지 않습니다. Cassandra는 일관성 수준과 관계없이 쓰기를 모든 복제본에 보내고, 몇 개의 응답을 기다릴지만 정합니다. 기다리는 수만큼 지연이 늘어 이 시뮬레이션에서 첫 쓰기 확인은 ONE이 300ms, QUORUM이 900ms입니다. 강한 읽기는 비용도 커서 DynamoDB는 최종 일관성 읽기에 절반의 읽기 단위를 매깁니다.",
    "R + W > N은 겹침을 보장할 뿐 선형화 가능성은 아닙니다. Cassandra 문서는 쓰기와 읽기를 모두 QUORUM으로 하면 확인된 쓰기를 읽기가 본다고 설명합니다. 쓰기가 진행 중일 때는 다른 문제가 남습니다. read_repair가 NONE이면 Cassandra는 단조 quorum 읽기를 보장하지 않아, quorum에 이르지 못한 쓰기가 한 읽기에 보였다가 다음 읽기에서 사라질 수 있습니다. 이 시뮬레이션에서 지연 1200ms, QUORUM/QUORUM, read_repair NONE이면 옛 값은 없지만 4번 뒤로 갑니다. 기본값인 BLOCKING은 복구 쓰기가 끝날 때까지 읽기를 기다리게 해 이를 막고, 테이블 옵션 read_repair는 Cassandra 4.0에 추가됐습니다.",
    "동시 쓰기는 타임스탬프로 한쪽이 조용히 사라집니다. Cassandra는 쓰기 타임스탬프로 마지막 쓰기 승리(last write wins) 규칙을 쓰고, 타임스탬프를 주지 않으면 코디네이터의 현재 시각(마이크로초)을 씁니다. S3도 같은 키에 동시에 PUT하면 더 늦은 타임스탬프가 이기고 객체 잠금은 지원하지 않습니다. 합쳐야 하는 값이면 CRDT를, 순서가 중요하면 조건부 쓰기를 씁니다.",
    "세션 보장은 클라이언트 하나의 이상만 막습니다. Vogels는 자기 쓰기 읽기, 세션, 단조 읽기를 최종 일관성의 변형으로 듭니다. Jepsen은 자기 쓰기 읽기가 클라이언트가 같은 서버에 붙어 있을 때만 가용하다고 설명합니다. Cosmos DB의 세션 수준은 세션 토큰으로 이를 지키고, 토큰이 없는 클라이언트의 읽기는 최종 일관성처럼 동작합니다.",
    "Cassandra Java 드라이버의 기본 수준은 LOCAL_ONE입니다. 4.19 드라이버의 reference.conf에서 basic.request.consistency 기본값은 LOCAL_ONE입니다. 설정 키를 잘못 쓰면 오류 없이 이 기본값으로 돌아가는 것을 research/verify/eventual-consistency에서 확인했습니다. LOCAL_QUORUM은 로컬 데이터센터 안에서만 최신 쓰기를 보장합니다.",
  ],
  cases: [
    {
      title: "Amazon DynamoDB: ConsistentRead",
      scenario:
        "읽기마다 최종 일관성과 강한 일관성을 고릅니다. GetItem, Query, Scan의 기본은 최종 일관성 읽기이고, 같은 읽기를 잠시 뒤 반복하면 최근 값이 나와야 합니다. ConsistentRead를 true로 주면 그 전에 성공한 모든 쓰기를 반영하지만, 테이블과 로컬 보조 인덱스에서만 됩니다. 글로벌 보조 인덱스와 스트림 읽기는 항상 최종 일관성입니다.",
      sourceLabel: "Amazon DynamoDB Developer Guide: DynamoDB read consistency",
      sourceUrl:
        "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html",
    },
    {
      title: "Apache Cassandra: 조정 가능한 일관성",
      scenario:
        "요청마다 기다릴 복제본 수를 고릅니다. 복제 계수 3에서 QUORUM은 2개이고, 읽기와 쓰기를 모두 QUORUM으로 하면 적어도 한 복제본이 양쪽에 들어갑니다. ONE이나 LOCAL_ONE은 처리량, 지연, 가용성을 얻는 대신 이 보장이 없습니다. 읽기 복구와 hinted handoff는 최선 노력이고, 최종 일관성을 보장하는 것은 Merkle 트리를 비교하는 안티 엔트로피 repair입니다.",
      sourceLabel: "Apache Cassandra docs: Dynamo (Tunable Consistency)",
      sourceUrl: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html",
    },
    {
      title: "Amazon S3: 2020년 12월 강한 read-after-write 일관성",
      scenario:
        "객체 덮어쓰기와 삭제 뒤의 읽기도 강한 일관성이 됐습니다. 그 전에는 새 객체 PUT만 read-after-write였고(먼저 GET이나 HEAD를 한 키는 예외), 덮어쓰기 PUT과 DELETE는 최종 일관성이었습니다. 2020년 12월 1일부터 모든 리전에서 객체의 PUT과 DELETE가 강한 read-after-write 일관성을 주고, 성공한 PUT 응답 뒤 시작한 GET과 LIST는 쓴 데이터를 돌려줍니다. ACL, 객체 태그, 메타데이터(HEAD) 읽기도 강한 일관성이고, AWS는 추가 비용이나 성능, 가용성 변화가 없다고 밝혔습니다. 갱신은 키 하나 단위이고, 버킷 설정은 지금도 최종 일관성이라 버전 관리를 처음 켜면 15분 기다린 뒤 쓰라고 권합니다.",
      sourceLabel: "AWS What's New: Amazon S3 strong read-after-write consistency (2020-12-01)",
      sourceUrl:
        "https://aws.amazon.com/about-aws/whats-new/2020/12/amazon-s3-now-delivers-strong-read-after-write-consistency-automatically-for-all-applications/",
    },
    {
      title: "Azure Cosmos DB: 세션 일관성",
      scenario:
        "세션 토큰으로 자기 쓰기 읽기를 지킵니다. 쓰기마다 클라이언트가 세션 토큰을 받고, 읽기 때 보낸 토큰만큼 최신이 아닌 복제본이면 다른 복제본이나 리전에 다시 묻습니다. Cosmos DB는 강한, 제한된 지연, 세션, 일관된 접두사, 최종의 다섯 수준을 두고, 강한 수준과 제한된 지연 수준은 두 복제본을 읽어 읽기 처리량이 절반입니다.",
      sourceLabel: "Azure Cosmos DB docs: Consistency level choices",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels",
    },
    {
      title: "LinkedIn, Yammer: PBS로 잰 불일치 구간",
      scenario:
        "운영 중인 저장소가 얼마나 빨리 일치하는지 예측했습니다. Bailis와 동료들은 Cassandra 쓰기 경로에 시간 정보를 붙여 표본을 모으고 몬테카를로 시뮬레이션으로 일관성을 예측했습니다. LinkedIn은 99.9%가 13.6ms 안에, Yammer는 202ms 안에 일치했습니다. 이 기능은 Cassandra 1.2.0에 들어갔습니다.",
      sourceLabel: "ACM Queue: Eventual Consistency Today (Bailis, Ghodsi 2013)",
      sourceUrl: "https://www.bailis.org/papers/eventual-queue2013.pdf",
    },
  ],
  alternatives: [
    {
      name: "선형화 가능성",
      reason:
        "모든 읽기가 완료된 마지막 쓰기를 봐야 할 때 씁니다. 분할 중에는 일부 노드가 답하지 못합니다. Cassandra는 Paxos로 경량 트랜잭션을 선형화 가능하게 합니다. 4.1과 5.0의 기본값 paxos_variant v1에서는 쓰기 하나에 네 번 왕복하고, 4.1에 들어온 v2는 두 번으로 줄입니다.",
    },
    {
      name: "자기 쓰기 읽기",
      reason:
        "사용자가 방금 쓴 값을 바로 봐야 할 때 최종 일관성 위에 더합니다. 클라이언트가 같은 서버에 붙어 있거나, 본 최신 버전을 세션에 들고 다니며 더 옛 읽기를 거릅니다.",
    },
    {
      name: "CRDT",
      reason:
        "여러 곳에서 동시에 쓰는 값을 잃지 않고 합쳐야 할 때 씁니다. 증가 연산을 모으는 G-counter처럼 적용 순서와 관계없이 같은 값으로 수렴하므로, 마지막 쓰기 승리로 쓰기를 버리지 않습니다.",
    },
    {
      name: "CAP 정리",
      reason:
        "분할 중에는 가용성과 선형화 가능한 일관성을 함께 가질 수 없다는 정리입니다. 최종 일관성은 가용성을 고른 시스템이 받아들이는 보장이고, 분할이 없을 때도 지연을 줄여 줍니다.",
    },
  ],
};
