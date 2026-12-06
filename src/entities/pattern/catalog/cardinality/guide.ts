import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cardinality.tsv
// 수치는 research/verify/cardinality에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (케이스마다 새 Prometheus 3.8.0이 client_golang v1.25.0 앱을 2초마다 30초 동안 수집).
export const guide: PatternGuide = {
  whenToUse: [
    "지표에 새 라벨을 더하기 전에. 시계열 수는 라벨마다 가진 값 수의 곱까지 늘 수 있습니다. Prometheus 문서는 대부분의 지표에 라벨을 두지 말고, 카디널리티를 10 아래로 두라고 권합니다. 기록한 로컬 실행에서 user_id 값을 10개에서 100,000개로 늘리자 head 시계열이 628개에서 100,618개가 됐습니다.",
    "Prometheus의 메모리나 쿼리 시간이 갑자기 늘었을 때. prometheus_tsdb_head_series로 시계열 수를 봅니다. Cloudflare는 go_memstats_alloc_bytes를 prometheus_tsdb_head_series로 나눠 시계열 하나에 드는 메모리를 어림합니다. 기록한 로컬 실행에서 user_id 100,000개일 때 이 값은 약 2.6KB였고, 쿼리는 기준 0.10ms에서 107ms가 됐습니다.",
    "히스토그램에 라벨을 붙일 때. 고전 히스토그램은 라벨 조합마다 버킷 수만큼 시계열을 만듭니다. 기록한 로컬 실행에서 user_id 10,000개의 기본 버킷 히스토그램은 시계열 140,084개였고, 네이티브 히스토그램은 10,006개였습니다.",
  ],
  whenNotToUse: [
    "사용자 ID, 이메일 주소, ID가 든 원래 경로를 라벨 값으로 쓸 때. Prometheus 문서는 값이 한없이 늘 수 있는 차원을 라벨에 담지 말라고 합니다. 기록한 로컬 실행에서 경로 10,000개를 그대로 쓰면 head 시계열이 10,618개, 경로 템플릿으로 바꾸면 618개였습니다.",
    "sample_limit만 있으면 메모리가 지켜진다고 볼 때. 한도를 넘으면 스크레이프 전체가 실패해 그 타깃의 지표를 모두 잃습니다. 기록한 로컬 실행에서 한도 5000을 넘은 앱의 시계열은 하나도 저장되지 않았지만, prometheus_tsdb_head_series는 기준 618개보다 많은 5,603개였습니다. 한도에 닿기 전에 받은 샘플 5,000개의 시계열이 head에 먼저 만들어졌기 때문입니다.",
    "개별 사용자의 행동을 지표로 따라가려 할 때. Prometheus 문서는 카디널리티가 100을 넘을 수 있으면 차원을 줄이거나 분석을 범용 처리 시스템으로 옮기라고 합니다. OpenTelemetry 문서는 지표의 메모리 비용이 속성 조합 수를 따라 늘고, 로그는 요청 수를 따라 는다고 설명합니다.",
  ],
  cases: [
    {
      title: "Cloudflare",
      scenario:
        "Prometheus 916대에 시계열 약 49억 개를 둡니다. 모든 스크레이프에 기본 한도를 겁니다. 시계열 하나의 라벨은 64개까지, 라벨 이름과 값은 128자와 512자까지, sample_limit는 200입니다. 한도를 올리는 변경은 CI가 모든 Prometheus에 남은 용량을 확인한 뒤에만 들어갑니다. TSDB 전체 시계열 수에 상한을 두고, sample_limit를 넘으면 넘는 새 시계열만 버리는 패치를 씁니다.",
      sourceLabel: "Cloudflare Blog: How Cloudflare runs Prometheus at scale (2023)",
      sourceUrl: "https://blog.cloudflare.com/how-cloudflare-runs-prometheus-at-scale/",
    },
    {
      title: "OpenTelemetry 지표 SDK",
      scenario:
        "지표 스트림마다 속성 조합을 기본 2,000개까지만 따로 셉니다. 넘는 조합의 측정값은 버리지 않고 otel.metric.overflow=true인 점 하나로 합치므로 전체 합계는 맞습니다. 대신 넘친 측정값은 원래 속성을 모두 잃어, 그 속성으로 거른 쿼리는 덜 셉니다.",
      sourceLabel: "OpenTelemetry Docs: Metrics, Cardinality limits",
      sourceUrl: "https://opentelemetry.io/docs/concepts/signals/metrics/",
    },
    {
      title: "Datadog 사용자 지정 지표",
      scenario:
        "지표 이름과 태그 값의 고유한 조합 하나가 사용자 지정 지표 하나입니다. 태그 값에는 host 태그도 들어갑니다. endpoint 태그에 값 2개, status 태그에 값 2개인 request.Latency는 사용자 지정 지표 4개로 셉니다.",
      sourceLabel: "Datadog Docs: Custom Metrics",
      sourceUrl: "https://docs.datadoghq.com/metrics/custom_metrics/",
    },
    {
      title: "Amazon CloudWatch",
      scenario:
        "차원(dimension)은 지표의 정체를 이루는 이름과 값의 쌍입니다. 지표 하나에 30개까지 붙일 수 있습니다. CloudWatch는 이름이 같아도 차원 조합이 다르면 다른 지표로 다룹니다. 통계는 게시할 때 쓴 차원 조합으로만 조회할 수 있습니다.",
      sourceLabel: "Amazon CloudWatch User Guide: Concepts",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch_concepts.html",
    },
    {
      title: "Prometheus node_exporter (문서 예시)",
      scenario:
        "node_exporter는 마운트된 파일 시스템마다 지표를 냅니다. 노드 10,000대면 node_filesystem_avail 하나가 시계열 약 100,000개가 되고, Prometheus가 감당할 수 있습니다. 여기에 사용자별 할당량을 더해 사용자 10,000명이 되면 시계열이 수천만 개가 되어 감당할 수 없다고 문서는 설명합니다.",
      sourceLabel: "Prometheus Docs: Instrumentation, Do not overuse labels",
      sourceUrl: "https://prometheus.io/docs/practices/instrumentation/#do-not-overuse-labels",
    },
  ],
  alternatives: [
    {
      name: "지표 유형",
      slug: "metric-types",
      reason:
        "히스토그램은 버킷마다 시계열이 생겨 라벨 조합 수의 영향이 배로 커집니다. 기록한 로컬 실행에서 기본 버킷 고전 히스토그램은 라벨 조합마다 시계열 14개, 네이티브 히스토그램은 1개였습니다.",
    },
    {
      name: "구조화 로깅",
      slug: "structured-logging",
      reason:
        "사용자 ID 같은 고유 값은 지표 라벨이 아니라 로그 필드로 남깁니다. OpenTelemetry 문서는 사용자 ID나 원래 URL 경로 같은 속성이 지표에서는 메모리를 한없이 늘릴 수 있다고 적습니다.",
    },
  ],
};
