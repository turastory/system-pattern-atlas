import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/three-pillars.tsv
// 수치는 research/verify/three-pillars에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (prom/prometheus v3.8.0, golang:1.26으로 빌드한 shop과 inventory, OpenTelemetry Go SDK 1.48).
export const guide: PatternGuide = {
  origin:
    "OpenTelemetry는 신호를 시스템의 활동을 설명하는 출력으로 정의하고 트레이스, 지표, 로그, 배기지를 지원합니다. 이벤트와 프로파일은 개발 중이거나 제안 단계입니다. 로그, 지표, 트레이스를 관측 가능성의 세 기둥이라 부르는 말은 널리 쓰이지만, Charity Majors는 이 셋이 데이터 형식일 뿐이라고 비판합니다.",
  whenToUse: [
    "이상이 생겼는지 늘 싸게 지켜볼 때 지표. OpenTelemetry는 지표가 많은 측정을 통계로 합친 집계 정보를 준다고 설명합니다. 기록한 로컬 실행에서 지표 샘플은 요청 1,800개 동안 960개였고, 그것만으로 p99와 5xx 비율이 오른 것을 보였습니다.",
    "어떤 요청이 무엇 때문에 실패했는지 찾을 때 로그. 기록한 로컬 실행에서 shop의 5xx 줄 68개는 모두 같은 오류 문구와 warehouse w3을 담고 있었습니다. 지표의 라벨은 route와 code뿐이었습니다.",
    "요청이 여러 서비스를 지나며 시간이 어디에 들었는지 볼 때 트레이스. OpenTelemetry는 트레이스를 요청이 애플리케이션을 지나는 경로로 설명합니다. 기록한 로컬 실행에서 407.0ms짜리 요청의 406.6ms가 inventory의 db.query 스팬에 있었습니다.",
  ],
  whenNotToUse: [
    "세 신호를 모았으니 관측 가능성이 생겼다고 볼 때. Charity Majors는 지표, 로그, 트레이스가 데이터 형식일 뿐 관측 가능성과는 관계가 없다고 쓰고, 밖에서 질문만으로 시스템의 어떤 내부 상태든 이해할 수 있는지를 기준으로 듭니다.",
    "지표 라벨로 사용자나 SKU를 나누려 할 때. Prometheus 문서는 라벨 값의 조합마다 새 시계열이 생긴다며, 사용자 ID처럼 값이 끝없이 많은 차원을 라벨에 넣지 말라고 합니다. 그런 질문은 로그나 트레이스의 필드로 답합니다.",
    "모든 요청의 트레이스를 그대로 남기려 할 때. 기록한 로컬 실행에서 요청 1,800개의 스팬은 5.74MB로, 로그 986.0KB의 약 6배였습니다. Dapper 논문은 Google의 첫 운영 버전이 후보 1,024개 중 평균 1개를 샘플링했다고 적습니다.",
  ],
  cases: [
    {
      title: "Google Dapper",
      scenario:
        "Google의 분산 트레이싱 시스템입니다. 트레이스를 트리, 스팬, 어노테이션으로 모델링합니다. 첫 운영 버전은 모든 프로세스에 같은 확률을 써서 후보 1,024개 중 평균 1개를 샘플링했고, 요청 수천 개 중 하나의 표본으로도 흔한 용도에 충분한 정보를 얻었다고 적습니다.",
      sourceLabel:
        "Google Research: Dapper, a Large-Scale Distributed Systems Tracing Infrastructure (2010)",
      sourceUrl:
        "https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/",
    },
    {
      title: "Grafana",
      scenario:
        "exemplar로 지표와 트레이스를 잇습니다. exemplar를 측정 구간을 대표하는 특정 트레이스로 정의하고 그래프 위에 별로 표시하며, 지원하는 데이터 소스는 Prometheus뿐입니다.",
      sourceLabel: "Grafana docs: Introduction to exemplars",
      sourceUrl: "https://grafana.com/docs/grafana/latest/fundamentals/exemplars/",
    },
    {
      title: "Honeycomb",
      scenario:
        "세 기둥 대신 넓은 구조화 이벤트 위에 만든 도구입니다. Charity Majors는 세 기둥 세대의 도구를 Observability 1.0으로 부르고, Honeycomb 같은 도구는 필드를 얼마든지 담는 구조화 로그 이벤트를 하나의 진실 공급원으로 삼는다고 설명합니다. 1.0은 집계와 무작위 exemplar만 줄 수 있다고 씁니다.",
      sourceLabel: "charity.wtf: Is It Time To Version Observability? (2024)",
      sourceUrl:
        "https://charity.wtf/2024/08/07/is-it-time-to-version-observability-signs-point-to-yes/",
    },
    {
      title: "OpenTelemetry",
      scenario:
        "트레이스, 지표, 로그를 한 프로젝트에서 다룹니다. 로그 레코드에 TraceId와 SpanId를 넣어 같은 실행 맥락의 로그와 트레이스를 잇고, 기존 로그를 활성 트레이스, 스팬과 자동으로 연결한다고 설명합니다.",
      sourceLabel: "OpenTelemetry docs: Logs",
      sourceUrl: "https://opentelemetry.io/docs/concepts/signals/logs/",
    },
  ],
  alternatives: [
    {
      name: "구조화 로깅",
      slug: "structured-logging",
      reason:
        "로그 기둥을 검색하고 집계할 수 있게 하는 방법입니다. trace_id도 필드로 남겨야 로그와 트레이스를 이을 수 있습니다.",
    },
    {
      name: "지표 유형",
      slug: "metric-types",
      reason:
        "지표 기둥은 카운터, 게이지, 히스토그램으로 수집합니다. 이 실행의 p99는 히스토그램에서, 5xx 비율은 카운터에서 나왔습니다.",
    },
    {
      name: "지표 카디널리티",
      slug: "cardinality",
      reason:
        "지표에 어떤 차원을 라벨로 둘 수 있는지 정합니다. Prometheus 문서는 사용자 ID 같은 값을 라벨에 넣지 말라고 합니다.",
    },
    {
      name: "분산 트레이싱",
      slug: "distributed-tracing",
      reason:
        "트레이스 기둥을 만드는 방법입니다. OpenTelemetry는 컨텍스트 전파가 분산 트레이싱을 가능하게 하는 핵심 개념이라고 설명합니다.",
    },
    {
      name: "네 가지 황금 신호",
      slug: "golden-signals",
      reason:
        "지표로 무엇을 볼지 정합니다. Google SRE 책은 지연, 트래픽, 오류, 포화를 모니터링의 네 가지 황금 신호로 듭니다.",
    },
  ],
};
