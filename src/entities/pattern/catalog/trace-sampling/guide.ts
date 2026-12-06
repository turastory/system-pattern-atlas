import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/trace-sampling.tsv
// 수치는 research/verify/trace-sampling에서 한 머신의 Docker(colima VM 4 vCPU)로 기록한 로컬
// 실행입니다(OpenTelemetry Go SDK v1.48.0, Collector contrib 0.166.0).
export const guide: PatternGuide = {
  whenToUse: [
    "트레이스를 초당 1,000개 이상 만들 때. OpenTelemetry 문서는 이때 샘플링을 고려하라고 합니다. Dapper 논문의 웹 검색 클러스터에서는 모든 요청을 트레이스하자 평균 지연이 16.3% 늘었고, 1/16보다 낮은 비율에서는 차이가 측정 오차 안에 들었습니다.",
    "오류와 느린 요청의 트레이스는 꼭 남겨야 할 때. 헤드 샘플링만으로는 오류가 있는 트레이스를 모두 남길 수 없어서 테일 샘플링을 씁니다. 기록한 로컬 실행에서 헤드 1%는 오류 40건 중 하나도 남기지 못했고, 테일 샘플링은 스팬 4.3%로 오류 40건과 느린 요청 83건을 모두 남겼습니다.",
    "서비스마다 샘플링 설정을 따로 두고 싶지 않을 때. 루트에서 비율을 정하고 하류는 ParentBased로 부모의 결정을 따르게 합니다. 기록한 실행에서 하류가 부모를 무시하자 요청 4,000건 중 3,630건이 부분 트레이스가 되었고, 모두 ParentBased일 때는 하나도 없었습니다.",
  ],
  whenNotToUse: [
    "트레이스가 초당 수십 개 이하일 때. OpenTelemetry 문서는 이 정도의 작은 트레이스만 만든다면 샘플링이 맞지 않을 수 있다고 합니다. Dapper 논문도 초당 수십 건 규모의 서비스는 모든 요청을 트레이스할 수 있다고 썼습니다.",
    "한 트레이스의 스팬을 한 Collector로 모을 수 없을 때. tail_sampling은 같은 트레이스의 스팬을 모두 같은 인스턴스가 받아야 제대로 결정합니다. 인스턴스가 여럿이면 trace ID로 보내는 loadbalancing 익스포터 계층이 앞에 있어야 합니다.",
    "샘플링한 트레이스 수로 전체 요청 수를 세려 할 때. 비율을 모르면 남은 트레이스가 얼마를 대표하는지 알 수 없습니다. Dapper 논문은 배포 중이던 적응형 샘플링에서 실제로 쓴 확률을 트레이스와 함께 기록해 분석 도구가 빈도를 정확히 세게 한다고 씁니다.",
  ],
  cases: [
    {
      title: "Google Dapper: 1/1024 샘플링과 수집 단계의 2차 샘플링",
      scenario:
        "애플리케이션의 오버헤드를 줄이려고 처음에는 모든 프로세스에서 후보 1,024개 중 하나를 샘플링했습니다. 저장소 쓰기량은 수집 단계에서 trace ID를 해시한 값으로 한 번 더 줄였고, trace ID로 정하므로 스팬이 아니라 트레이스 단위로 남기거나 버렸습니다. 운영 클러스터는 샘플링한 뒤에도 하루 1TB가 넘는 트레이스 데이터를 만들었습니다.",
      sourceLabel:
        "Sigelman et al.: Dapper, a Large-Scale Distributed Systems Tracing Infrastructure (2010)",
      sourceUrl:
        "https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/",
    },
    {
      title: "Jaeger: 원격 샘플링과 적응형 샘플링",
      scenario:
        "SDK가 샘플링 전략을 Jaeger 백엔드에서 받아 오는 원격 샘플링은 헤드 샘플링의 한 형태입니다. 설정이 없으면 모든 서비스에 확률 0.1%의 기본 정책을 돌려줍니다. 적응형 샘플링은 서비스와 엔드포인트 조합마다 확률을 다시 계산해 수집량을 target_samples_per_second에 맞춥니다.",
      sourceLabel: "Jaeger docs (v2.23): Sampling",
      sourceUrl: "https://www.jaegertracing.io/docs/latest/architecture/sampling/",
    },
    {
      title: "Uber: 일별 계절성에 맞춘 샘플링 전략",
      scenario:
        "비즈니스 트래픽에 강한 일별 계절성이 있어 고정 비율은 한가할 때 너무 낮고 붐빌 때 너무 높을 수 있었습니다. Jaeger 클라이언트가 백엔드에서 샘플링 전략을 받아 오게 해 결정을 서비스 개발자에게서 떼어 냈고, 전략은 전부 샘플링, 확률 샘플링, 처리량 제한 세 가지였습니다.",
      sourceLabel: "Uber Engineering: Evolving Distributed Tracing at Uber Engineering (2017)",
      sourceUrl: "https://www.uber.com/blog/distributed-tracing/",
    },
    {
      title: "OpenTelemetry Collector: tail_sampling 프로세서",
      scenario:
        "status_code, latency, probabilistic 같은 정책으로 트레이스를 고르며, 기본으로 decision_wait 30초 동안 스팬을 모으고 트레이스 50,000개를 메모리에 둡니다. 같은 트레이스의 스팬은 모두 같은 인스턴스가 받아야 하므로, 규모를 키울 때는 loadbalancing 익스포터 계층과 tail_sampling 계층을 나눠 둘 것을 권합니다.",
      sourceLabel: "OpenTelemetry Collector contrib: Tail Sampling Processor README",
      sourceUrl:
        "https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md",
    },
  ],
  alternatives: [
    {
      name: "분산 트레이싱",
      slug: "distributed-tracing",
      reason:
        "샘플링이 비용을 줄이는 대상입니다. 트레이싱은 모든 요청을 남기면 비용이 커서 샘플링을 전제로 운영하고, 샘플링 결정은 트레이스 컨텍스트의 sampled 플래그로 서비스 사이를 넘어갑니다.",
    },
    {
      name: "구조화 로깅",
      slug: "structured-logging",
      reason:
        "로그 레코드는 TraceId, SpanId와 함께 W3C trace flag를 담습니다. 로그에서 그 요청의 트레이스를 찾고, 그 트레이스가 샘플링되었는지 볼 수 있습니다.",
    },
  ],
};
