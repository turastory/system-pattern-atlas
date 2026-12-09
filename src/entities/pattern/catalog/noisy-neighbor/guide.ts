import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/noisy-neighbor.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "다른 테넌트가 바쁠 때만 요청이 느려지거나 실패할 때. 같은 요청이 다른 때는 성공하고 무작위로 실패하는 듯 보이면 시끄러운 이웃을 의심합니다. Azure 아키텍처 센터는 자원을 많이 쓰지 않는 테넌트에게 생기는 실패를 이 문제의 신호로 꼽습니다. 이 시뮬레이션에서 tenant-a가 초당 60건으로 늘자, 초당 3건만 보내는 다른 테넌트의 요청은 대부분 429를 받고, 처리된 요청도 최대 약 1.4초를 기다립니다.",
    "공유 큐 하나가 한 테넌트의 요청으로 찰 때. 큐가 하나면 뒤에 온 요청은 테넌트와 상관없이 앞선 요청을 모두 기다립니다. Kubernetes API Priority and Fairness 문서는 queues를 1로 두면 공정 큐잉이 사실상 꺼진다고 설명합니다.",
    "공유 DB나 캐시를 한 작업이 독차지할 때. 한 테넌트의 무거운 쿼리가 DB의 커넥션, CPU, 디스크를 쓰면 같은 DB를 쓰는 다른 기능이 느려집니다. Azure 아키텍처 센터는 테넌트가 돌릴 수 있는 무거운 쿼리를 반환 건수나 쿼리 시간 상한으로 제한하라고 권합니다.",
    "같은 노드의 컨테이너가 CPU와 메모리를 다툴 때. Kubernetes에서 CPU 제한(limit)을 넘으려는 컨테이너는 스로틀링되고, 메모리 제한을 넘은 컨테이너는 커널이 메모리 압박을 감지하면 OOM으로 종료될 수 있습니다. 제한이 없는 컨테이너는 네임스페이스 기본값(LimitRange)이 없으면 노드의 CPU와 메모리를 모두 쓸 수 있습니다.",
  ],
  whenNotToUse: [
    "격리로 풀리지 않는 전체 용량 초과. 테넌트마다 조금씩 쓰는데 합이 용량을 넘는 경우입니다. Azure 아키텍처 센터는 이때 규모를 늘리거나 사용 패턴이 다른 테넌트를 여러 스탬프로 나눠 배치하라고 권합니다.",
    "남는 자원을 빌려 쓰는 경우. 이것은 문제가 아닙니다. Kubernetes에서 노드에 여유가 있으면 컨테이너는 요청값(request)보다 많이 쓸 수 있고, 경합이 생기면 CPU 시간은 요청값이 클수록 많이 받습니다. 문제는 경합이 생겼을 때 남의 몫까지 가져가는 경우입니다.",
    "한 테넌트만 느리고 이웃은 멀쩡할 때. 다른 원인입니다. 그 테넌트의 데이터 크기나 요청 패턴을 먼저 봅니다. 테넌트별 사용량을 기록해 두어야 둘을 구분할 수 있습니다.",
  ],
  cases: [
    {
      title: "GitHub, 2026년 10월 6일",
      scenario:
        "마이그레이션 작업이 공유 DB의 커넥션을 다 썼습니다. GitHub Enterprise Importer가 아주 큰 쿼리를 한꺼번에 보냈고, 이 쿼리가 평소 트래픽과 함께 DB 커넥션을 모두 써서 같은 DB를 쓰는 github.com 기능의 요청이 실패하거나 느려졌습니다. 정점에서 전체 요청의 약 1.3%가 실패하거나 시간 초과됐습니다. GitHub는 쿼리를 작고 크기가 일정하게 바꾸고, DB가 과부하일 때 임포터가 물러나게 하고 있습니다.",
      sourceLabel: "GitHub Blog: GitHub availability report: October 2026",
      sourceUrl:
        "https://blog.github.com/news-insights/company-news/github-availability-report-october-2026/",
    },
    {
      title: "Discord, Cassandra 메시지 클러스터",
      scenario:
        "한 채널에 몰린 읽기가 같은 노드의 다른 쿼리를 느리게 했습니다. 트래픽이 몰린 파티션(핫 파티션)을 맡은 노드가 밀리면서 그 노드로 가는 다른 쿼리도 늦어졌고, 쿼럼 읽기와 쓰기 때문에 사용자 영향이 넓어졌습니다. Discord는 DB 앞에 데이터 서비스를 두고 같은 행에 대한 동시 요청을 쿼리 한 번으로 합쳤습니다.",
      sourceLabel: "Discord Blog: How Discord Stores Trillions of Messages",
      sourceUrl: "https://discord.com/blog/how-discord-stores-trillions-of-messages",
    },
    {
      title: "Amazon Route 53: 셔플 샤딩",
      scenario:
        "DDoS 공격을 받은 도메인이 다른 도메인에 영향을 주지 않게 했습니다. Route 53은 용량을 가상 네임서버 2,048개로 나누고, 도메인마다 그중 4개를 셔플 샤드로 배정합니다. 가능한 조합은 약 7,300억 가지이고, 어떤 두 도메인도 가상 네임서버를 2개보다 많이 공유하지 않게 배정합니다.",
      sourceLabel: "AWS Builders' Library: Workload isolation using shuffle-sharding",
      sourceUrl:
        "https://builder.aws.com/content/3F06NpJ8YeoIGP8VHTw4n81pFn8/workload-isolation-using-shuffle-sharding",
    },
  ],
  alternatives: [
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason: "테넌트나 작업 종류마다 자원을 나눕니다. 한쪽이 다른 쪽 몫을 쓰지 못합니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "테넌트마다 요청 상한을 둡니다. 한 테넌트가 공유 용량을 독차지하기 전에 넘친 요청을 거절합니다.",
    },
    {
      name: "셔플 샤딩",
      slug: "shuffle-sharding",
      reason:
        "테넌트마다 작업자 조합을 다르게 배정합니다. 한 테넌트가 망가뜨린 작업자를 모두 함께 쓰는 다른 테넌트가 드뭅니다.",
    },
    {
      name: "셀 기반 아키텍처",
      slug: "cell-based-architecture",
      reason: "테넌트를 셀로 나눕니다. 한 셀의 문제가 다른 셀의 테넌트에게 닿지 않습니다.",
    },
    {
      name: "리소스 요청과 제한",
      slug: "resource-requests-limits",
      reason:
        "파드마다 CPU와 메모리의 요청값과 상한을 둡니다. 같은 노드의 다른 파드 몫을 침범하지 못합니다.",
    },
  ],
};
