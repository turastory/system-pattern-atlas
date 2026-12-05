import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/active-active.tsv
// 실행 기록: research/verify/active-active (nginx 1.29.3, PostgreSQL 17.12, evidence/verify/active-active)
export const guide: PatternGuide = {
  whenToUse: [
    "장애 때 넘기는 시간 없이 계속 요청을 받아야 할 때. AWS는 multi-site active/active에는 장애 조치라는 것이 없고, 맞게 구현하면 대부분의 재해에서 복구 시간을 0에 가깝게 줄일 수 있다고 설명합니다.",
    "사용자와 가까운 곳에서 요청을 처리하고 싶을 때. AWS는 읽기를 사용자와 가장 가까운 리전에서 처리하는 설계(read local)가 흔하다고 설명합니다. Route 53은 지리적 근접이나 지연 시간 기준으로 리전을 고르는 정책을 지원합니다.",
    "두 번째 환경을 운영 규모로 이미 세웠을 때. AWS는 두 번째 리전에 전체 환경을 세운다면 active/active로 쓰는 편이 낫다고 보는 고객이 많다고 설명합니다.",
  ],
  whenNotToUse: [
    "각 쪽이 평소 절반 넘게 일해야 할 때. 두 쪽 중 하나가 빠지면 남은 쪽이 모든 요청을 받습니다. 이 항목의 기록에서 60%씩 일하던 두 쪽 중 하나를 빼자, 남은 쪽까지 nginx에서 빠져 1.5초쯤 뒤부터 모든 요청이 실패했습니다.",
    "같은 데이터를 여러 곳에서 고쳐야 하는데 합치는 규칙이 없을 때. 이 항목의 PostgreSQL 기록에서 두 쪽이 같은 행을 고치자 값이 서로 엇갈렸고, 400번의 증가가 214로 끝났습니다. DynamoDB global tables의 MREC 모드는 마지막 쓰기만 남깁니다.",
    "구성과 비용을 감당하기 어려울 때. AWS는 multi-site active/active가 재해 복구에서 가장 복잡하고 비싼 방법이라고 설명합니다. 두 리전으로 트래픽을 받지 않아도 된다면 웜 스탠바이가 더 경제적이라고 덧붙입니다.",
  ],
  cases: [
    {
      title: "Amazon DynamoDB: global tables",
      scenario:
        "모든 리전의 복제본이 읽기와 쓰기를 받습니다. 기본 모드(MREC)는 변경을 보통 1초 안에 비동기로 복제하고, 동시에 고친 항목은 마지막 쓰기만 남깁니다. MRSC 모드는 쓰기를 다른 리전에 동기로 복제해 RPO 0을 지원하는 대신 쓰기 지연이 더 큽니다.",
      sourceLabel: "Amazon DynamoDB Developer Guide: How global tables work",
      sourceUrl:
        "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html",
    },
    {
      title: "Amazon: 가용 영역을 잃어도 버티는 과잉 프로비저닝",
      scenario:
        "가용 영역 하나가 망가져도 새 EC2 인스턴스를 띄우지 않고 계속 동작하도록 미리 용량을 둡니다. 가용 영역 세 곳을 쓰면 50%를 더 프로비저닝합니다.",
      sourceLabel: "Amazon Builders' Library: Static stability using Availability Zones",
      sourceUrl:
        "https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones",
    },
    {
      title: "Uber: 리전마다 계산하고 한 리전이 갱신하기",
      scenario:
        "서지 가격은 리전마다 Flink 작업이 따로 계산합니다. 모든 리전에서 도는 서비스가 결과를 갱신할 주 리전 하나를 정하고, 그 리전에 장애가 나면 다른 리전을 주 리전으로 정합니다.",
      sourceLabel: "Uber Engineering: Disaster Recovery for Multi-Region Kafka at Uber",
      sourceUrl: "https://www.uber.com/blog/kafka/",
    },
  ],
  alternatives: [
    {
      name: "액티브-패시브",
      slug: "active-passive",
      reason:
        "쓰기를 한 곳에서만 받고 싶을 때 씁니다. 쓰기 충돌은 없지만, 장애 때 감지와 승격 시간 동안 멈추고 대기 쪽은 평소 놀립니다.",
    },
    {
      name: "CRDT",
      slug: "crdt",
      reason:
        "같은 데이터를 여러 쪽에서 동시에 써야 할 때 함께 씁니다. 어느 순서로 합쳐도 같은 결과가 나오게 해 쓰기 충돌을 없앱니다.",
    },
    {
      name: "재해 복구 전략",
      slug: "disaster-recovery-strategies",
      reason:
        "복구 시간과 데이터 유실 목표에 맞는 비용을 고를 때 봅니다. AWS는 백업 복원, 파일럿 라이트, 웜 스탠바이, 멀티 사이트 active/active 순으로 비용과 복잡도가 커진다고 설명합니다.",
    },
  ],
};
