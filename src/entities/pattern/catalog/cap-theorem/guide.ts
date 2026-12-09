import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cap-theorem.tsv
// 실행 기록: research/verify/cap-theorem (Go 1.26.0 go test 안의 모델, MySQL 8.0.34 mysqld
// --validate-config, Apple M4 Pro 한 대; evidence/verify/cap-theorem)
export const guide: PatternGuide = {
  origin:
    "Eric Brewer가 2000년 7월 PODC 기조연설에서 일관성(Consistency), 가용성(Availability), 네트워크 분할 내성(Partition tolerance)의 머리글자로 내놓은 추측입니다. Seth Gilbert와 Nancy Lynch가 2002년 ACM SIGACT News에 비동기 네트워크 모델에서의 증명을 실었고, Brewer는 2012년 IEEE Computer 글 'CAP Twelve Years Later'에서 '셋 중 둘'이라는 표현을 바로잡았습니다.",
  whenToUse: [
    "복제한 데이터가 분할 중 무엇을 할지 정해야 할 때. Brewer의 2000년 발표는 가용성을 포기하는 예로 과반 프로토콜과 소수 쪽 분할을 쓸 수 없게 하는 방식을, 일관성을 포기하는 예로 만료와 리스, 충돌 해결, DNS와 웹 캐시를 들었습니다. 이 시뮬레이션에서 CP는 분할 중 r3로 간 요청 23개에 하나도 답하지 않았고, AP는 모두 답했지만 분할 중 읽기 47개가 옛 값이었습니다.",
    "데이터베이스가 과반을 잃었을 때의 동작을 읽을 때. MySQL Group Replication은 과반을 잃은 쪽이 받은 트랜잭션을 막아 두고, group_replication_unreachable_majority_timeout을 정하지 않으면 소수 쪽 멤버가 스스로 ERROR 상태로 가지 않습니다. 이 항목의 기록에서 mysqld 8.0.34가 이 값의 기본값을 0으로 보고했고, -1을 넣은 설정도 오류 없이 0으로 바꿔 받아들였습니다.",
    "AP를 골라 분할 뒤 상태를 합치는 방법을 정해야 할 때. Brewer는 마지막 쓰기 승리가 일부 갱신을 무시한다고 쓰고, 분할 뒤 수렴이 증명된 CRDT를 소개합니다. 이 시뮬레이션에서 마지막 쓰기 승리는 응답받은 증가 160개 중 13개를 잃었고, 복제본별 개수를 합친 카운터는 하나도 잃지 않았습니다.",
  ],
  whenNotToUse: [
    "분할이 없을 때의 설계를 정당화할 때. Abadi는 CAP이 분할이 없을 때는 아무 제약도 두지 않는다고 지적하고, 분할이 없을 때 일관성을 낮춘 시스템을 CAP 때문이라고 보는 것은 잘못이라고 씁니다. 그때의 선택은 지연과 일관성 사이에 있고 PACELC가 다룹니다. 이 시뮬레이션에서 분할이 없으면 세 방식 모두 요청 300개에 답하고 옛 값 읽기가 0개였습니다.",
    "시스템 전체에 CA, CP, AP 꼬리표 하나를 붙이려 할 때. Brewer는 C와 A의 선택이 한 시스템 안에서도 아주 잘게 여러 번 일어나고, 세 성질이 있고 없고보다 정도의 문제라고 씁니다. Gilbert와 Lynch는 일관성과 가용성을 둘 다 내주는 시스템도 있다고 적습니다.",
    "트랜잭션 격리나 데이터 정합성 일반을 따질 때. Gilbert와 Lynch는 CAP의 원자적 일관성이 요청과 응답 하나의 성질이고, 트랜잭션에 대한 ACID의 일관성과 다르다고 설명합니다.",
  ],
  cases: [
    {
      title: "MySQL Group Replication: 과반을 잃은 쪽은 트랜잭션을 막아 둠",
      scenario:
        "과반을 잃은 쪽은 그룹을 스스로 다시 구성하지 못하고 멈춥니다. 멤버 다섯 중 셋과 연결이 끊긴 두 멤버는 상대가 죽었는지 분할됐는지 알 수 없기 때문입니다. 소수 쪽이 받은 트랜잭션은 쿼럼에 이를 수 없어 막혀 있다가, group_replication_unreachable_majority_timeout이 지나면 롤백되고 멤버는 ERROR 상태로 갑니다.",
      sourceLabel: "MySQL 8.0 Reference Manual: Handling a Network Partition and Loss of Quorum",
      sourceUrl:
        "https://dev.mysql.com/doc/refman/8.0/en/group-replication-network-partitioning.html",
    },
    {
      title: "Amazon Dynamo: 항상 쓸 수 있는 장바구니",
      scenario:
        "쓰기를 거절하지 않으려고 일관성을 내줍니다. 장바구니 서비스는 네트워크와 서버 장애 중에도 상품 담기와 빼기를 받아야 해서, Dynamo는 일부 장애 상황에서 일관성을 희생합니다. 갈라진 버전은 읽을 때 애플리케이션이 합치므로 '장바구니 담기'는 잃지 않지만, 지운 상품이 다시 나타날 수 있습니다.",
      sourceLabel: "DeCandia et al., Dynamo: Amazon's Highly Available Key-value Store, SOSP 2007",
      sourceUrl: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    },
    {
      title: "Brewer의 ATM 예: 분할 모드에서 한도까지만 인출",
      scenario:
        "ATM은 강한 일관성이 맞아 보이지만 실제로는 가용성을 앞세웁니다. 분할 중 대기 모드에서는 순인출액을 한도(예: 200달러)까지만 허용하고, 분할 뒤 잔액이 음수가 되면 은행이 수수료를 물리고 상환을 받는 보상으로 처리합니다.",
      sourceLabel:
        'Eric Brewer, CAP Twelve Years Later: How the "Rules" Have Changed (InfoQ, from IEEE Computer)',
      sourceUrl:
        "https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/",
    },
  ],
  alternatives: [
    {
      name: "PACELC",
      slug: "pacelc",
      reason:
        "CAP에 분할이 없을 때의 선택을 더한 확장입니다. Abadi는 분할 중에는 가용성과 일관성, 분할이 없을 때는 지연과 일관성 사이에서 고른다고 정리합니다.",
    },
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "분할 중 가용성을 고른 시스템이 대신 받아들이는 일관성 모델입니다. Dynamo는 모든 갱신이 결국 모든 복제본에 닿는 최종 일관성 저장소로 설계됐습니다.",
    },
    {
      name: "네트워크 파티션",
      slug: "network-partition",
      reason:
        "CAP의 선택이 드러나는 장애입니다. Brewer는 분할을 통신의 시간 제한으로 보고, 그 시간 안에 일관성을 이루지 못하면 분할로 본다고 씁니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "CAP 정리의 일관성(C)입니다. Gilbert와 Lynch는 증명에서 원자적, 곧 선형화 가능한 일관성을 썼습니다.",
    },
    {
      name: "FLP 불가능성",
      slug: "flp-impossibility",
      reason:
        "합의의 불가능성 결과입니다. Gilbert와 Lynch는 합의가 원자적 읽기/쓰기 레지스터보다 어려우므로, CAP 정리에서 분할이 나는 시스템은 합의를 이룰 수 없다는 결론도 나온다고 씁니다. FLP는 분할이 없고 프로세스 하나만 멈출 수 있는 비동기 시스템에서도 합의가 불가능함을 보였습니다.",
    },
  ],
};
