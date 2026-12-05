import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cell-based-architecture.tsv
// 실행 기록: research/verify/cell-based-architecture (Envoy 1.36.4, Go 1.26; evidence/verify/cell-based-architecture)
export const guide: PatternGuide = {
  whenToUse: [
    "한 번의 장애나 배포가 모든 고객에게 닿으면 안 될 때. 셀은 잘못된 배포나 독 요청 같은 장애를 셀 하나에 가둡니다. AWS는 셀 10개가 요청 100개를 나눠 받으면 한 셀의 장애가 요청 90%에 닿지 않는다고 설명합니다. 한 컨테이너 안에서 프로세스 2개씩을 셀로 둔 이 항목의 기록에서, 호스트를 죽이는 요청은 공유 플릿에서 테넌트 12개 모두에, 셀 3개에서는 같은 셀의 테넌트 4개에만 실패를 냈습니다.",
    "요청을 나눌 파티션 키가 분명할 때. 고객 ID나 리소스 ID처럼 대부분의 API 호출에서 바로 얻을 수 있는 값이 좋습니다. 여러 셀에 걸치는 요청은 피할 수 없지만 소수여야 합니다. AWS는 그 한 방법으로 셀끼리 직접 부르지 않고 셀 라우터를 다시 거치게 하는 방식을 듭니다.",
    "한 인스턴스의 확장 한계나 비선형 비용에 닿을 때. Azure Architecture Center는 셀(스탬프)을 더 배포해 거의 선형으로 확장한다고 설명합니다. AWS는 셀 크기에 상한을 두면 셀 하나를 최대 규모로 시험할 수 있다고 설명합니다.",
  ],
  whenNotToUse: [
    "서비스가 단순하고 한 인스턴스로 충분히 확장될 때. Azure Architecture Center는 이 경우 셀이 맞지 않을 수 있다고 설명합니다. 셀은 인프라 사본을 여러 벌 두므로 운영 비용이 크게 늘어납니다.",
    "모든 인스턴스가 같은 데이터를 봐야 할 때. 셀은 상태를 나누지 않습니다. Azure는 모든 인스턴스에 데이터를 복제해야 하면 Geode 패턴을, 일부 구성 요소만 확장하면 데이터 저장소 샤딩을 먼저 보라고 권합니다.",
    "셀을 배포하고 옮길 자동화가 없을 때. 셀 기반 아키텍처에서는 워크로드 인스턴스가 수십, 수백 개가 되고, AWS는 처음부터 자동화된 CI/CD가 꼭 필요하다고 설명합니다. 셀 사이에 테넌트를 옮기는 일도 직접 만든 로직이 필요합니다.",
  ],
  cases: [
    {
      title: "AWS: 셀 기반 아키텍처로 영향 범위 줄이기",
      scenario:
        "AWS Well-Architected 문서는 셀 기반 아키텍처를 셀 라우터, 셀, 컨트롤 플레인으로 나눕니다. 셀 라우터는 요청을 맞는 셀로 보내는 일만 하는 가장 얇은 층이고, 컨트롤 플레인은 셀을 만들고 없애고 고객을 옮깁니다. 호스트 30대를 셀로 나눠도 호스트는 그대로 30대일 수 있다고 설명합니다.",
      sourceLabel: "AWS Well-Architected: What is a cell-based architecture?",
      sourceUrl:
        "https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html",
    },
    {
      title: "Slack: 가용 영역을 셀로 보기",
      scenario:
        "Slack은 2021년 6월 가용 영역 사이 네트워크가 간헐적으로 끊긴 회색 장애 뒤 셀 구조로 옮겼습니다. 가용 영역 하나를 셀로 보고, 서비스가 자기 영역 안의 트래픽만 받도록 나눴습니다. 영역 하나의 트래픽을 5분 안에 최대한 빼는 drain을 두고, 가중치로 1% 단위씩 뺍니다.",
      sourceLabel: "Slack Engineering: Slack's Migration to a Cellular Architecture",
      sourceUrl: "https://slack.engineering/slacks-migration-to-a-cellular-architecture/",
    },
    {
      title: "Azure: Deployment Stamps",
      scenario:
        "Azure는 같은 구성 요소와 데이터 저장소를 한 묶음으로 여러 벌 배포하고, 각 묶음(스탬프, 스케일 유닛, 셀)이 정해진 테넌트만 받게 합니다. 예시 구성에서는 API Management가 Cosmos DB에 저장한 테넌트와 스탬프의 매핑을 읽어 요청을 보냅니다. 업데이트는 일부 스탬프에 먼저 배포하고 점차 넓힐 수 있습니다.",
      sourceLabel: "Azure Architecture Center: Deployment Stamps pattern",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/architecture/patterns/deployment-stamp",
    },
    {
      title: "Amazon: 작업자 8개를 샤드 4개로 나누기",
      scenario:
        "AWS Builders' Library는 모든 작업자가 모든 일을 받으면 특정 요청이 첫 작업자를 쓰러뜨리고 남은 작업자로 번진다고 설명합니다. 작업자 8개를 2개씩 샤드 4개로 나누면 영향 범위가 25%로 줄어듭니다. 고객마다 다른 작업자 조합을 주는 셔플 샤딩은 이 범위를 더 좁힙니다.",
      sourceLabel: "AWS Builders' Library: Workload isolation using shuffle-sharding",
      sourceUrl:
        "https://builder.aws.com/content/3F06NpJ8YeoIGP8VHTw4n81pFn8/workload-isolation-using-shuffle-sharding",
    },
  ],
  alternatives: [
    {
      name: "셔플 샤딩",
      slug: "shuffle-sharding",
      reason:
        "같은 셀 고객끼리 운명을 함께하는 것도 줄일 때 씁니다. 둘 다 장애 영향 범위를 줄이지만 셀은 고정된 칸으로, 셔플 샤딩은 고객마다 다른 노드 조합으로 나눕니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "한 프로세스 안에서 자원을 나눌 때 씁니다. 셀 기반 아키텍처는 격벽을 서비스 전체 스택 규모로 적용한 것입니다.",
    },
    {
      name: "다중 가용 영역 배포",
      slug: "multi-az",
      reason:
        "함께 씁니다. 셀은 가용 영역, 리전, 전역 단위로 만들 수 있고, Slack은 가용 영역 하나를 셀로 봅니다.",
    },
    {
      name: "잘못된 설정 배포",
      slug: "bad-config-push",
      reason:
        "셀이 막는 장애입니다. 셀 단위로 차례로 배포하면 잘못된 설정이 한 번에 전체로 퍼지지 않습니다.",
    },
    {
      name: "시끄러운 이웃",
      slug: "noisy-neighbor",
      reason:
        "셀이 영향 범위를 줄이는 장애입니다. AWS는 모든 고객이 모든 인스턴스를 함께 쓰면 바쁜 고객 하나가 모두를 압도할 수 있다고 설명하고, Azure는 자원을 더 많이 쓰는 고객을 다른 인프라 묶음에 둘 수 있다고 설명합니다. 같은 셀의 테넌트는 여전히 그 영향을 함께 받습니다.",
    },
  ],
};
