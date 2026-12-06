import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/metric-types.tsv
// 수치는 research/verify/metric-types에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (Prometheus 3.8.0이 client_golang v1.25.0으로 계측한 Go 앱을 5초마다 수집).
export const guide: PatternGuide = {
  whenToUse: [
    "요청 수나 오류 수처럼 쌓이는 사건을 셀 때. 카운터로 내보내고 rate()로 읽습니다. rate()는 프로세스 재시작으로 생긴 카운터 리셋을 보정합니다. 기록한 로컬 실행에서 30초에 재시작한 앱이 처리한 3,898건 가운데 리셋을 보정한 카운터 표본은 3,881건을 셌습니다.",
    "지금 상태를 보여 줄 때. 처리 중인 요청 수, 메모리 사용량처럼 오르내리는 값은 게이지로 냅니다. Prometheus 문서는 게이지에 rate()를 쓰지 말라고 합니다. 저장되는 값은 긁는 순간의 값이라서, 기록한 로컬 실행에서 5초마다 긁은 게이지는 7초마다 몰린 요청 9번 가운데 2번만 봤습니다.",
    "여러 인스턴스를 합친 지연 분위수가 필요할 때. 히스토그램의 버킷을 sum by (le)로 더한 뒤 histogram_quantile()로 구합니다. 기록한 로컬 실행에서 인스턴스 셋을 합친 10ms 버킷 히스토그램의 p99는 545.7ms로 실제 546.3ms와 거의 같았습니다. Prometheus 문서는 쓸 수 있으면 네이티브 히스토그램을 권합니다.",
  ],
  whenNotToUse: [
    "줄어들 수 있는 값을 카운터로 낼 때. Prometheus 문서는 값이 줄어들 수 있으면 게이지라고 합니다. rate()는 값이 줄어든 지점을 카운터 리셋으로 보기 때문에, 줄어드는 값에 쓰면 증가량이 틀립니다.",
    "여러 인스턴스의 요약 분위수를 평균 낼 때. Prometheus 문서는 요약의 분위수는 합칠 수 없고 평균은 통계적으로 의미 없는 값이 된다고 적습니다. 기록한 로컬 실행에서 세 인스턴스 p99의 평균은 360.2ms였고, 전체 요청의 실제 p99는 546.3ms였습니다.",
    "보려는 값의 범위를 따지지 않고 기본 버킷을 쓸 때. client_golang 문서는 기본 버킷이 네트워크 서비스의 응답 시간에 맞춘 것이고, 대개는 용도에 맞게 정해야 한다고 적습니다. 기록한 로컬 실행에서 300ms 근처에 몰린 지연의 p99는 실제 323.9ms였지만, 기본 버킷으로는 497.5ms가 나왔습니다.",
  ],
  cases: [
    {
      title: "Prometheus Go 클라이언트(client_golang)",
      scenario:
        "Counter, Gauge, Histogram, Summary를 따로 만듭니다. 히스토그램의 기본 버킷 DefBuckets는 5ms에서 10초까지 11개입니다. NativeHistogramBucketFactor를 1보다 크게 주면 네이티브 히스토그램이 되고, 이때 버킷을 따로 주지 않으면 고전 버킷은 만들지 않습니다. 요약은 기본으로 최근 10분의 관측으로 분위수를 계산합니다.",
      sourceLabel: "pkg.go.dev: client_golang prometheus package",
      sourceUrl: "https://pkg.go.dev/github.com/prometheus/client_golang/prometheus",
    },
    {
      title: "OpenTelemetry 지표 데이터 모델",
      scenario:
        "기본 지표 점은 네 종류입니다. Sum, Gauge, Histogram, Exponential Histogram입니다. 단조 증가하는 Sum은 시계열 모델의 카운터가 되고, 단조가 아닌 Sum은 게이지가 됩니다. Prometheus처럼 시작 시각부터 누적한 값(cumulative)을 보내는 방식과, StatsD처럼 직전 보고 뒤의 변화량(delta)을 보내는 방식을 모두 표현합니다.",
      sourceLabel: "OpenTelemetry: Metrics Data Model",
      sourceUrl: "https://opentelemetry.io/docs/specs/otel/metrics/data-model/",
    },
    {
      title: "Datadog: HISTOGRAM과 DISTRIBUTION",
      scenario:
        "HISTOGRAM은 에이전트에서 집계합니다. 에이전트가 정해진 간격의 값을 모아 평균, 중앙값, 95번째 백분위수 같은 지표를 따로 보냅니다. DISTRIBUTION은 원시 값을 모두 서버로 보내, 인프라 전체에 걸친 분포와 백분위수를 서버에서 계산합니다.",
      sourceLabel: "Datadog Docs: Metric Types",
      sourceUrl: "https://docs.datadoghq.com/metrics/types/",
    },
    {
      title: "Micrometer: 백분위수 히스토그램",
      scenario:
        "백분위수를 앱에서 계산하거나 버킷으로 보냅니다. publishPercentiles는 앱에서 계산한 백분위수를 보내고, publishPercentileHistogram은 모니터링 시스템이 백분위수를 계산할 버킷을 보냅니다. 문서는 앱에서 계산한 백분위수는 태그끼리 합칠 수 없고, Prometheus는 histogram_quantile로 버킷에서 백분위수를 구한다고 적습니다.",
      sourceLabel: "Micrometer Docs: Histograms and Percentiles",
      sourceUrl:
        "https://docs.micrometer.io/micrometer/reference/concepts/histogram-quantiles.html",
    },
    {
      title: "Google SRE: 지연을 버킷으로 세기",
      scenario:
        "평균 지연은 느린 꼬리를 가립니다. Google SRE 책은 실제 지연 값 대신 0에서 10ms, 10에서 30ms, 30에서 100ms처럼 지연 구간별 요청 수를 모으라고 하고, 경계를 대략 3배씩 지수적으로 늘리면 분포를 보기 쉽다고 적습니다.",
      sourceLabel: "Google SRE Book: Monitoring Distributed Systems",
      sourceUrl: "https://sre.google/sre-book/monitoring-distributed-systems/",
    },
  ],
  alternatives: [
    {
      name: "지표 카디널리티",
      slug: "cardinality",
      reason:
        "지표 유형을 고르면 라벨 조합 하나가 시계열 몇 개가 되는지도 정해집니다. 기록한 로컬 실행에서 기본 버킷 고전 히스토그램은 라벨 조합마다 14개, 네이티브 히스토그램은 1개였습니다.",
    },
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "지연은 평균보다 백분위수로 봅니다. 여러 인스턴스의 백분위수는 히스토그램을 합쳐 구합니다. Prometheus 문서는 요약 분위수의 평균을 통계적으로 의미 없는 값이라고 적습니다.",
    },
    {
      name: "로그, 지표, 트레이스",
      slug: "three-pillars",
      reason:
        "지표는 관측 신호의 하나입니다. 카운터, 게이지, 히스토그램으로 숫자를 모읍니다. OpenTelemetry는 지표 계측기로 Counter, UpDownCounter, Gauge, Histogram을 둡니다.",
    },
  ],
};
