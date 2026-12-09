import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/pacelc.tsv
// 실행 기록: research/verify/pacelc (Go 1.26.0 go test 안의 모델, MySQL 8.0.34 mysqld
// --validate-config, Apple M4 Pro 한 대; evidence/verify/pacelc)
export const guide: PatternGuide = {
  origin:
    "Yale 대학의 Daniel Abadi가 IEEE Computer 2012년 2월호 글 'Consistency Tradeoffs in Modern Distributed Database System Design'에서 내놓은 표현입니다. 'pass-elk'로 읽고, 분할(P)이면 가용성(A)과 일관성(C), 그렇지 않으면(Else) 지연(L)과 일관성(C)이라는 뜻의 머리글자입니다.",
  whenToUse: [
    "분할이 없을 때 복제 설정이 무엇을 고르는지 정해야 할 때. Abadi는 지연과 일관성의 맞바꿈이 분할이 없는 평소 운영 내내 있고, CAP보다 설계에 더 큰 영향을 줬다고 볼 수 있다고 씁니다. 이 시뮬레이션에서 비동기 복제와 가까운 복제본 읽기는 읽기 중앙값 2.2 ms에 옛 값 33.1%였고, 모든 복제본을 기다리는 쓰기는 중앙값 132.3 ms에 옛 값 0%였습니다.",
    "여러 지역에 복제하는 저장소의 일관성 모드를 고를 때. Abadi는 이 맞바꿈이 WAN으로 복제할 때 커진다고 씁니다. DynamoDB global tables의 MRSC는 쓰기와 강한 일관성 읽기의 지연이 MREC보다 높고, MREC는 다른 리전에서 바뀐 항목을 옛 값으로 읽을 수 있습니다.",
    "어떤 시스템이 왜 일관성을 낮췄는지 따질 때. Abadi는 PNUTS가 평소에는 지연을 위해 일관성을 낮추지만 분할 중에는 가용성을 낮추는 기본 설정이라는 점을 들어, 일관성을 낮춘 이유가 CAP보다 지연에 있다고 봅니다.",
  ],
  whenNotToUse: [
    "데이터를 복제하지 않는 시스템일 때. Abadi는 지연과 일관성의 맞바꿈(ELC)이 데이터를 복제하는 시스템에만 해당한다고 씁니다. 복제하지 않는 시스템은 노드 하나의 장애나 과부하가 곧 가용성 문제이고, 그는 이것도 극단적인 지연으로 봅니다.",
    "PA/EL 같은 꼬리표 하나로 시스템을 고를 때. Abadi는 분산 데이터베이스의 맞바꿈이 복잡해 CAP도 PACELC도 전부를 설명하지 못한다고 씁니다. 그의 분류는 2012년 당시 기본 설정과 원래 설계를 기준으로 하고, Dynamo, Cassandra, Riak도 R + W를 늘려 일관성 쪽으로 옮길 수 있습니다.",
    "R + W > N만으로 선형화 가능성을 기대할 때. Abadi는 쿼럼 프로토콜만으로는 Gilbert와 Lynch가 정의한 일관성을 보장하기에 부족하다고 씁니다. 이 항목의 검사도 읽기 시작 전에 응답받은 쓰기를 놓쳤는지만 셉니다.",
  ],
  cases: [
    {
      title: "Yahoo PNUTS: 평소에는 지연, 분할 중에는 일관성 (PC/EL)",
      scenario:
        "갱신은 항목의 마스터가 받고, 읽기는 아무 복제본에서나 합니다. 마스터는 갱신을 WAN 너머 복제본에 비동기로 전파합니다. 마스터가 소수 쪽 분할에 갇히면 기본 설정에서는 그 항목을 갱신할 수 없게 만듭니다. Abadi는 이 때문에 PNUTS를 PC/EL로 분류합니다.",
      sourceLabel:
        "Abadi, Consistency Tradeoffs in Modern Distributed Database System Design, IEEE Computer, Feb 2012",
      sourceUrl: "https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf",
    },
    {
      title: "MongoDB (2012년 분류): 평소에는 일관성, 분할 중에는 가용성 (PA/EC)",
      scenario:
        "평소에는 읽기와 쓰기의 일관성을 보장합니다. 마스터가 고장 나거나 분할되면 아직 복제되지 않은 쓰기를 로컬 롤백 디렉터리에 두고, 나머지가 새 마스터를 뽑아 계속 읽고 씁니다. Abadi는 소수 쪽이 응답하지 않아 CAP의 정의로는 가용하지 않지만, 분할이 가용성보다 일관성 문제를 더 일으켜 PA/EC로 분류한다고 설명합니다.",
      sourceLabel:
        "Abadi, Consistency Tradeoffs in Modern Distributed Database System Design, IEEE Computer, Feb 2012",
      sourceUrl: "https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf",
    },
    {
      title: "Amazon DynamoDB global tables: MREC와 MRSC",
      scenario:
        "일관성 모드는 테이블을 만들 때 고르고 나중에 바꿀 수 없습니다. 기본인 MREC는 항목 변경을 다른 리전에 비동기로, 보통 1초 안에 복제하고 동시 수정은 마지막 쓰기 승리로 정합니다. MRSC는 쓰기가 성공을 돌려주기 전에 다른 리전 적어도 하나에 동기로 복제하고, 쓰기와 강한 일관성 읽기의 지연이 MREC보다 높습니다.",
      sourceLabel: "Amazon DynamoDB Developer Guide: How DynamoDB global tables work",
      sourceUrl:
        "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html",
    },
    {
      title: "MySQL Group Replication: 세션마다 고를 수 있는 일관성 수준",
      scenario:
        "일관성 수준에 따라 쓰기나 읽기가 기다립니다. group_replication_consistency는 그룹 전체나 세션마다 정하고, 기본값 EVENTUAL은 다른 멤버의 적용을 기다리지 않아 한 멤버에서 다른 멤버보다 먼저 보일 수 있습니다. AFTER는 쓰기 트랜잭션이 다른 모든 멤버에 적용될 때까지, BEFORE는 트랜잭션이 앞선 트랜잭션이 모두 적용될 때까지 기다립니다. 매뉴얼은 읽기가 대부분인 그룹에 AFTER를, 쓰기가 많고 가끔 읽는 경우에 BEFORE를 권합니다.",
      sourceLabel: "MySQL 8.0 Reference Manual: Configuring Transaction Consistency Guarantees",
      sourceUrl:
        "https://dev.mysql.com/doc/refman/8.0/en/group-replication-configuring-consistency-guarantees.html",
    },
  ],
  alternatives: [
    {
      name: "CAP 정리",
      slug: "cap-theorem",
      reason:
        "PACELC의 앞부분(PAC)입니다. Abadi는 CAP이 분할 중의 제약만 말하고 평소 운영에는 아무 제약도 두지 않는다고 지적하며, 평소의 지연과 일관성 선택을 더해 PACELC로 고쳐 씁니다.",
    },
    {
      name: "복제 지연",
      slug: "replication-lag",
      reason:
        "분할이 없을 때 지연을 골라 비동기로 복제하면 받아들이는 현상입니다. Abadi는 아무 노드에서나 읽으면 전파 중 위치마다 버전이 달라 일관되지 않은 읽기가 생긴다고 씁니다.",
    },
    {
      name: "반동기 복제",
      slug: "semi-sync-replication",
      reason:
        "일부 복제본만 동기로 기다려 일관성 쪽으로 옮기는 선택입니다. Abadi는 일부는 동기, 나머지는 비동기로 보내는 조합을 복제 방식 하나로 듭니다.",
    },
    {
      name: "쿼럼",
      slug: "quorum",
      reason:
        "읽기와 쓰기가 기다리는 복제본 수로 지연과 일관성 사이 위치를 정합니다. Abadi는 R + W > N이면 읽기가 동기로 갱신된 노드를 만나 일관성을 지킬 수 있지만 지연은 남는다고 씁니다.",
    },
  ],
};
