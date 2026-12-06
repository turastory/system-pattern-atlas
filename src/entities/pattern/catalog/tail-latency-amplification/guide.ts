import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/tail-latency-amplification.tsv
// 기록한 실행: research/verify/tail-latency-amplification/run.sh (Go HTTP 리프, results.tsv)
export const guide: PatternGuide = {
  origin:
    "Jeffrey Dean과 Luiz André Barroso가 2013년 CACM 글 『The Tail at Scale』에서 설명했습니다. 이 글은 구성 요소의 지연 편차가 서비스 수준에서 커진다고 쓰고, 그 편차를 견디는 시스템을 tail-tolerant라 부릅니다.",
  whenToUse: [
    "요청 하나가 여러 서버의 응답을 모두 기다릴 때. 그 요청은 가장 느린 서버만큼 늦습니다. 100번에 1번 1초 걸리는 서버 100대의 응답을 모두 모으면 사용자 요청의 63%가 1초를 넘깁니다.",
    "서버마다 지연은 정상인데 사용자 지연의 p99가 높을 때. Google의 실제 팬아웃 서비스에서 리프 하나의 99번째 백분위 지연은 10ms였고, 모든 리프가 끝나는 99번째 백분위 지연은 140ms였습니다. 95%의 리프가 끝나는 99번째 백분위 지연은 70ms여서, 가장 느린 5%를 기다리는 데 전체의 절반이 들었습니다.",
    "팬아웃 수가 커지면서 중앙값까지 느려질 때. Google SRE 책은 백엔드 하나의 99번째 백분위가 프론트엔드의 중앙값이 되기 쉽다고 씁니다. 기록한 실행에서 리프 100대에 팬아웃하자 p50이 11.4ms에서 102.6ms로 올랐습니다.",
    "백그라운드 작업이 서버마다 다른 시각에 돌 때. 『The Tail at Scale』은 맞추지 않으면 늘 몇 대가 백그라운드 작업 중이어서 모든 요청의 꼬리가 길어진다고 합니다. 큰 팬아웃 서비스에서는 여러 머신의 백그라운드 작업을 같은 짧은 시간에 몰아 그동안의 요청만 느리게 하는 편이 나을 때가 있습니다.",
  ],
  whenNotToUse: [
    "모든 서버가 함께 느릴 때. 1-(1-p)^n은 서버가 서로 독립으로 느릴 때의 식입니다. 함께 느려지면 팬아웃 수와 관계없이 요청이 느리므로 공유 자원이나 과부하에서 원인을 찾습니다. 『The Tail at Scale』의 요청 안 기법도 원인이 여러 복제본에 함께 걸리지 않을 때만 효과가 있습니다.",
    "요청이 서버 한두 대만 기다릴 때. 서버 한 대에서 느린 요청 비율은 그 서버의 비율 그대로입니다. 『The Tail at Scale』은 리프 한두 대에 먼저 보내는 canary 요청이 지연을 조금만 더한다고 하며, 한 서버만 기다리면 모든 서버를 기다릴 때보다 편차가 훨씬 작기 때문이라고 설명합니다.",
    "호출이 직렬로 이어진 체인의 지연일 때. 이때 전체 지연은 각 호출 지연의 합이라 분포 모양이 팬아웃과 다르게 바뀝니다. Marc Brooker는 직렬 체인에서도 드문 꼬리가 분포의 분산을 크게 늘린다고 설명합니다.",
  ],
  cases: [
    {
      title: "Google: 큰 팬아웃 서비스의 리프 완료 시간",
      scenario:
        "루트가 중간 서버를 거쳐 아주 많은 리프 서버에 요청을 나눕니다. 루트에서 잰 99번째 백분위 지연이 리프 하나는 10ms, 모든 리프는 140ms였습니다. 95%의 리프만 기다리면 70ms여서, 가장 느린 5%를 기다리는 데 전체 99번째 백분위 지연의 절반이 들었습니다.",
      sourceLabel: "Dean, Barroso: The Tail at Scale (CACM, 2013), Table 1",
      sourceUrl: "https://www.barroso.org/publications/TheTailAtScale.pdf",
    },
    {
      title: "Amazon: 150개가 넘는 서비스와 99.9번째 백분위 SLA",
      scenario:
        "페이지 요청 하나가 보통 150개가 넘는 서비스에 요청을 보내 응답을 만듭니다. 평균이나 중앙값으로 정한 SLA는 분포 끝의 고객을 다루지 못하므로, Amazon은 SLA를 99.9번째 백분위로 정하고 잽니다. Dynamo를 쓰는 서비스의 전형적인 SLA는 읽기와 쓰기의 99.9%가 300ms 안에 끝나는 것입니다.",
      sourceLabel: "DeCandia et al.: Dynamo, Amazon's Highly Available Key-value Store (SOSP 2007)",
      sourceUrl: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    },
    {
      title: "Google 검색: 충분한 결과와 생략할 수 있는 하위 시스템",
      scenario:
        "리프 서버 중 충분한 비율이 응답하면 조금 불완전한 결과로 답합니다. 특정 리프가 가장 좋은 결과를 가질 확률은 1,000번에 1번보다 낮습니다. 광고나 맞춤법 교정 결과가 제시간에 오지 않으면 빼고 답하며, 이렇게 답하는 일이 드물게 남도록 조정합니다.",
      sourceLabel:
        "Dean, Barroso: The Tail at Scale (CACM, 2013), Large Information Retrieval Systems",
      sourceUrl: "https://www.barroso.org/publications/TheTailAtScale.pdf",
    },
    {
      title: "Elasticsearch: adaptive replica selection",
      scenario:
        "검색 요청을 보낼 복제본을 응답 지연과 큐 길이로 고릅니다. 기본으로 켜져 있고, 이전 요청의 응답 시간, 이전 검색에 걸린 시간, 검색 스레드 풀의 큐 길이를 봅니다. cluster.routing.use_adaptive_replica_selection을 false로 두면 라운드 로빈으로 돌아가 검색이 느려질 수 있습니다.",
      sourceLabel: "Elastic Docs: Search shard routing",
      sourceUrl:
        "https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-shard-routing",
    },
  ],
  alternatives: [
    {
      name: "헤지 요청",
      slug: "hedged-requests",
      reason:
        "늦은 하위 요청을 다른 복제본에도 보냅니다. 가장 느린 한 곳을 기다리지 않는 대신 사본만큼 부하가 늘고, 여러 번 실행해도 되는 요청에만 씁니다.",
    },
    {
      name: "이상치 감지",
      slug: "outlier-detection",
      reason:
        "오류가 잦은 호스트를 부하 분산 대상에서 잠시 뺍니다. Envoy의 outlier detection은 연속 5xx, 타임아웃 같은 연결 실패, 성공률로 판정하고 지연은 보지 않습니다. 타임아웃 안에 답하는 느린 호스트는 빼지 못하므로 지연 기반 격리와 다릅니다.",
    },
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "꼬리 지연을 드러내는 측정입니다. 평균은 꼬리와 그 변화를 가리므로, p99 같은 높은 백분위수를 봐야 이 장애가 일찍 보입니다.",
    },
    {
      name: "시끄러운 이웃",
      slug: "noisy-neighbor",
      reason:
        "이 장애의 흔한 원인입니다. 공유 자원 경합이 일부 서버를 간헐적으로 느리게 해 팬아웃 요청 전체를 늦춥니다.",
    },
  ],
};
