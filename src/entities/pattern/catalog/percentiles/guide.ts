import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/percentiles.tsv
// 수치는 research/verify/percentiles에서 한 머신의 Docker(colima VM 4 vCPU)로 기록한 로컬
// 실행입니다(golang:1.26 컨테이너의 Go HTTP 서버와 부하 생성기).
export const guide: PatternGuide = {
  whenToUse: [
    "지연 지표나 SLO를 정할 때. Google SRE 책은 지표를 평균보다 분포로 보고 백분위수를 쓰라고 합니다. 사용자는 조금 느려도 응답 시간 편차가 작은 시스템을 선호한다는 사용자 연구가 있어, 일부 SRE 팀은 높은 백분위만 본다고 씁니다.",
    "요청 대부분은 빠르고 일부만 느린 서비스를 볼 때. 평균은 전형적인 요청보다 크고 느린 요청보다 훨씬 작은 값이 됩니다. 기록한 로컬 실행에서 서버가 40초 중 2초 멈추자 평균은 28.27ms, p50은 2.41ms, p99는 806.61ms였습니다.",
    "여러 인스턴스의 지연을 한 숫자로 합칠 때. 히스토그램의 버킷 수를 먼저 더하고 분위수를 구합니다. Prometheus 문서는 summary의 분위수를 평균 내는 쿼리를 나쁜 예로, sum by (le) 뒤 histogram_quantile을 좋은 예로 듭니다. 기록한 실행에서 p99 네 개의 평균은 실제 p99 503.06ms를 208.46ms로, 15.97ms를 209.46ms로 잘못 보였습니다.",
    "요청 하나가 여러 백엔드를 함께 기다릴 때. Google SRE 책은 백엔드 하나의 99번째 백분위가 프론트엔드의 중앙값이 되기 쉽다고 씁니다. 기록한 실행에서 백엔드 100대를 부르자 사용자 요청의 66.7%가 백엔드 p99를 넘었습니다.",
  ],
  whenNotToUse: [
    "표본이 적은 구간의 높은 백분위수를 읽을 때. 가장 가까운 순위로 구한 p99는 표본이 100개는 되어야 최댓값과 달라지고 p99.9는 1,000개가 필요합니다. 기록한 실행에서 요청 100건씩 나눈 창의 p99는 2.66ms에서 59.09ms까지 흩어졌습니다.",
    "미리 계산한 분위수를 나중에 합쳐야 할 때. Prometheus summary는 계측할 때 고른 분위수와 시간 창만 내보내고, 다른 분위수나 창은 나중에 계산할 수 없으며 집계도 할 수 없습니다. 이때는 히스토그램을 씁니다.",
    "부하 도구가 응답을 기다린 뒤 다음 요청을 보낼 때. 느린 구간에 요청을 덜 보내므로 높은 백분위수가 실제보다 낮게 나옵니다. wrk2 README의 예에서 1.4초 멈춤을 넣자 보정한 99번째 백분위는 1.27초, 보정하지 않은 값은 6.04ms였습니다.",
  ],
  cases: [
    {
      title: "Amazon: 99.9번째 백분위로 정한 SLA",
      scenario:
        "평균이나 중앙값으로 정한 SLA는 분포 끝의 고객을 다루지 못하므로 SLA를 99.9번째 백분위로 정하고 잽니다. 그보다 높은 백분위를 고르지 않은 것은 성능을 그만큼 높이는 비용이 크게 늘어난다는 비용 대비 효과 분석 때문입니다. 2006년 12월 성수기에 잰 Dynamo의 읽기와 쓰기 지연은 99.9번째 백분위가 평균보다 한 자릿수 컸습니다.",
      sourceLabel: "DeCandia et al.: Dynamo, Amazon's Highly Available Key-value Store (SOSP 2007)",
      sourceUrl: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    },
    {
      title: "Google SRE: 평균으로는 보이지 않는 느린 5%",
      scenario:
        "그림 4-1의 시스템은 전형적인 요청이 약 50ms에 끝나지만 요청의 5%가 20배 느립니다. 평균 지연만으로 감시하고 알림을 걸면 하루 내내 동작 변화가 보이지 않는다고 씁니다. 같은 그림은 50번째, 85번째, 95번째, 99번째 백분위 지연을 함께 그립니다.",
      sourceLabel: "Google SRE book, ch. 4 Service Level Objectives",
      sourceUrl: "https://sre.google/sre-book/service-level-objectives/",
    },
    {
      title: "Prometheus: histogram과 summary",
      scenario:
        "histogram은 버킷 수를 내보내 서버에서 histogram_quantile로 분위수를 추정하고, 버킷 경계가 같으면 인스턴스끼리 합칠 수 있습니다. 오차는 분위수가 든 버킷의 폭까지입니다. 요청이 거의 220ms에 몰린 예에서 버킷 추정은 295ms였고, 분포가 320ms로 옮겨 가자 95번째 백분위를 443ms로 추정했습니다.",
      sourceLabel: "Prometheus docs: Histograms and summaries",
      sourceUrl: "https://prometheus.io/docs/practices/histograms/",
    },
    {
      title: "Elasticsearch: 근사로 구하는 percentiles 집계",
      scenario:
        "percentiles 집계는 TDigest 알고리즘으로 백분위를 근사하며, 따로 정하지 않으면 1, 5, 25, 50, 75, 95, 99번째 백분위를 돌려줍니다. 기본 compression은 100이고, 99번째 같은 극단의 백분위가 덜 극단적인 백분위보다 정확합니다. 지연 측정에는 HDR Histogram 구현을 고를 수도 있습니다.",
      sourceLabel: "Elastic Docs: Percentiles aggregation",
      sourceUrl:
        "https://www.elastic.co/docs/reference/aggregations/search-aggregations-metrics-percentile-aggregation",
    },
  ],
  alternatives: [
    {
      name: "꼬리 지연 증폭",
      slug: "tail-latency-amplification",
      reason:
        "백분위수가 드러내는 장애입니다. 요청 하나가 서버 여러 대를 기다리면 서버 하나의 드문 p99가 사용자 요청에서는 흔한 지연이 됩니다.",
    },
    {
      name: "조정된 누락",
      slug: "coordinated-omission",
      reason:
        "백분위수를 재는 쪽의 오류입니다. 부하 도구가 느린 구간 요청을 빠뜨리면 측정한 높은 백분위수가 실제보다 낮게 나옵니다.",
    },
    {
      name: "헤지 요청",
      slug: "hedged-requests",
      reason:
        "백분위수를 기준으로 동작하는 대응입니다. 『The Tail at Scale』은 첫 요청이 95번째 백분위 예상 지연을 넘길 때만 두 번째 요청을 보내 추가 부하를 약 5%로 묶습니다.",
    },
    {
      name: "지표 유형",
      slug: "metric-types",
      reason:
        "백분위수를 계산할 재료를 정합니다. 여러 인스턴스의 백분위수는 히스토그램을 모아 계산해야 하고, 인스턴스별 값을 평균 낼 수 없습니다.",
    },
    {
      name: "SLI와 SLO",
      slug: "sli-slo",
      reason:
        "백분위수를 목표로 씁니다. Google SRE 책의 SLO 예는 Get RPC 호출의 99%가 100ms 안에 끝나는 식으로 지연 목표를 백분위로 정합니다.",
    },
  ],
};
