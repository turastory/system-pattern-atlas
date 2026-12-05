import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/shuffle-sharding.tsv
export const guide: PatternGuide = {
  origin:
    "카드 한 벌을 섞어 패를 나눠 주듯 작업자 조합을 나눠 준다는 데서 온 이름입니다. Amazon Route 53 팀이 적은 자원으로 DNS 서비스를 DDoS 공격에서 지키려고 만들었습니다. Colm MacCárthaigh가 2014년 AWS Architecture 블로그에서 오픈 소스 Route 53 Infima 라이브러리의 기법으로 소개했습니다.",
  whenToUse: [
    "한 고객의 요청이 작업자를 멈추게 할 수 있을 때. 특정 요청이나 요청 폭주(DDoS)가 작업자를 쓰러뜨리는 경우입니다. 모든 작업자를 함께 쓰면 남은 작업자가 일을 넘겨받으며 문제가 번져 서비스 전체가 멈춥니다. 이 시뮬레이션에서 독 요청 하나가 작업자 8개를 모두 멈춥니다.",
    "여러 고객이 같은 플릿을 함께 쓸 때. AWS는 이 패턴으로 멀티테넌트 서비스의 고객마다 단일 테넌트 같은 경험을 준다고 설명합니다. Grafana Mimir 문서는 셔플 샤딩을 끄면 OOM을 일으키는 테넌트 하나가 모든 테넌트에 영향을 줄 수 있다고 적습니다.",
    "고정 샤드로는 피해 범위를 더 줄이기 어려울 때. 고정 샤딩의 피해 범위는 샤드 수에 비례해서만 줄어, 샤드가 100개여도 고객 1%가 영향을 받습니다. 셔플 샤딩에서는 작업자가 늘수록 조합이 빠르게 늘어납니다. 작업자 8개에서 2개씩 고르면 28가지, Route 53처럼 2,048개에서 4개씩 고르면 약 7,300억 가지입니다.",
  ],
  whenNotToUse: [
    "클라이언트가 패의 다른 작업자로 재시도하지 못할 때. 패끼리 작업자를 공유하므로, 재시도가 없으면 망가진 작업자를 함께 쓰는 고객의 요청도 실패합니다. 고객 28명에게 서로 다른 패를 준 이 시뮬레이션에서 재시도가 없으면 작업자 하나를 공유한 고객 12명이 요청의 절반을 잃습니다.",
    "샤드가 전체 작업자 수에 비해 작지 않을 때. Mimir 문서는 테넌트 샤드가 전체 인스턴스에 비해 작아야 다른 테넌트와 겹치지 않을 가능성이 높다고 설명합니다. 샤드 크기가 인스턴스 수 이상이면 Mimir는 셔플 샤딩을 끄고 모든 인스턴스를 씁니다.",
    "모든 작업자에 한꺼번에 닿는 장애를 막으려 할 때. 셔플 샤딩은 특정 사용자나 고객의 요청에서 시작된 장애를 격리합니다. 모든 패는 같은 작업자들에서 고르므로, 작업자가 모두 같은 원인으로 멈추면 어느 패에도 살아 있는 작업자가 남지 않습니다.",
  ],
  cases: [
    {
      title: "Amazon Route 53: 도메인마다 가상 네임서버 4개",
      scenario:
        "DDoS 공격을 받은 도메인이 다른 도메인에 영향을 주지 않게 했습니다. Route 53은 용량을 가상 네임서버 2,048개로 나누고 도메인마다 4개를 셔플 샤드로 줍니다. 가능한 조합은 약 7,300억 가지이고, 어떤 두 도메인도 가상 네임서버를 2개보다 많이 공유하지 않게 배정합니다. 공격받은 도메인은 전용 공격 대응 용량으로 격리합니다.",
      sourceLabel: "AWS Builders' Library: Workload isolation using shuffle-sharding",
      sourceUrl:
        "https://builder.aws.com/content/3F06NpJ8YeoIGP8VHTw4n81pFn8/workload-isolation-using-shuffle-sharding",
    },
    {
      title: "Grafana Mimir: 컴포넌트마다 테넌트 샤드",
      scenario:
        "테넌트마다 ingester, querier, store-gateway, ruler, compactor의 일부만 씁니다. 파티션 50개에서 테넌트마다 4개를 주면 조합은 약 23만 가지이고, 두 테넌트가 하나도 공유하지 않을 확률은 71%, 모두 겹칠 확률은 0.0004%입니다. 죽음의 쿼리가 querier를 차례로 쓰러뜨리지 않도록, 멈춘 querier를 샤드에 잠시 남겨 두는 query-scheduler의 실험적 설정 querier-forget-delay가 있습니다.",
      sourceLabel: "Grafana Mimir Docs: Configure Grafana Mimir shuffle sharding",
      sourceUrl: "https://grafana.com/docs/mimir/latest/configure/configure-shuffle-sharding/",
    },
    {
      title: "Kubernetes API Priority and Fairness: 큐의 패",
      scenario:
        "요청이 적은 흐름을 요청이 많은 흐름에서 떼어 놓으려고 큐를 셔플 샤딩합니다. 흐름 식별자를 해시해 큐 handSize개를 패로 나누고, 요청은 그중 가장 짧은 큐에 들어갑니다. 기본값은 queues 64, handSize 8입니다. 문서의 표에서 이 값으로 요청이 많은 흐름 1개가 적은 흐름의 큐를 모두 덮을 확률은 약 44억분의 1, 16개면 약 36%입니다.",
      sourceLabel: "Kubernetes Docs: API Priority and Fairness",
      sourceUrl: "https://kubernetes.io/docs/concepts/cluster-administration/flow-control/",
    },
  ],
  alternatives: [
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "자원을 고정된 칸으로 나눌 때. 한 칸 안의 고객은 함께 영향을 받습니다. 셔플 샤딩은 칸을 고객마다 다르게 골라 그 범위를 좁힙니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "바쁜 고객 하나가 용량을 독차지하는 것이 문제일 때. 고객마다 요청 상한을 둡니다. 요청 하나가 작업자를 멈추게 하는 독 요청은 막지 못합니다.",
    },
    {
      name: "셀 기반 아키텍처",
      slug: "cell-based-architecture",
      reason:
        "격리 단위를 작업자가 아니라 서비스 스택 전체로 키울 때. 고객을 고정된 셀에 나눠, 한 셀의 문제가 다른 셀의 고객에게 닿지 않게 합니다.",
    },
  ],
};
