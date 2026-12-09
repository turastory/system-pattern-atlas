import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/structured-logging.tsv
// 수치는 research/verify/structured-logging에서 한 머신으로 기록한 로컬 실행입니다
// (golang:1.26 컨테이너의 Go, 호스트의 grep과 jq, timberio/vector 0.63 컨테이너).
export const guide: PatternGuide = {
  whenToUse: [
    "로그를 사람보다 도구가 더 많이 읽을 때. Go 블로그는 키와 값의 쌍으로 남긴 로그를 빠르고 믿을 수 있게 파싱, 필터, 검색, 분석할 수 있다고 설명합니다. 기록한 로컬 실행에서 printf 문장을 grep으로 거르자 정답 49명 중 22명을 놓치고 2명을 잘못 짚었고, 같은 이벤트를 slog JSON으로 남겨 jq로 거르자 49명을 정확히 찾았습니다.",
    "로그에 사용자 입력이 들어갈 때. OWASP는 비구조화 텍스트 로그에 CR, LF 문자로 가짜 항목을 넣을 수 있다며 JSON 같은 구조화 형식을 권합니다. 기록한 로컬 실행에서 줄바꿈이 든 검색어 하나가 printf 로그에 진짜와 같은 형식의 5xx 줄을 만들었고, slog JSON은 같은 값을 필드 안에 \\n으로 적었습니다.",
    "요청 하나가 여러 서비스를 지날 때. 같은 request_id를 필드로 남기면 서비스 사이의 줄을 정확히 이을 수 있습니다. 기록한 로컬 실행에서 실패한 gateway 요청 18건은 request_id로 orders 줄을 하나씩 찾았고, 시간으로만 찾으면 후보가 23개에서 56개였습니다.",
  ],
  whenNotToUse: [
    "사람이 바로 읽는 출력이 더 중요할 때. Stripe는 key=value 관례가 기계와 사람의 가독성 사이의 절충이라고 설명합니다. 기록한 로컬 실행에서 이벤트당 크기는 printf 73.6바이트, slog 텍스트 123.0바이트, slog JSON 154.5바이트였습니다.",
    "필드 이름을 합의하지 못할 때. 필터는 키 이름이 다른 줄을 오류 없이 건너뜁니다. 기록한 로컬 실행에서 timeout 경로만 user_id 대신 userId를 쓰자 같은 jq가 49명 중 22명을 놓쳤습니다. OpenTelemetry는 구조화 로그를 만드는 것이 안정된 스키마라고 설명합니다.",
    "아주 자주 도는 코드에서 줄마다 남길 때. 기록한 로컬 실행에서 필드 5개짜리 slog JSON 호출은 이 머신에서 한 번에 729.7ns였습니다. slog 문서는 로그 이벤트가 버려져도 호출 인자는 항상 계산된다고 적고, 꺼진 호출에서 불필요한 계산을 피하는 방법으로 LogValuer를 듭니다.",
  ],
  cases: [
    {
      title: "Stripe",
      scenario:
        "요청 끝에 canonical log line 한 줄을 남깁니다. 요청마다 서비스마다 핵심 값을 key=value 형식으로 모은 줄이며, 이 줄 하나로 쿼리와 집계를 더 빨리 쓰고 더 빨리 돌린다고 설명합니다.",
      sourceLabel: "Stripe blog: Fast and flexible observability with canonical log lines (2019)",
      sourceUrl: "https://stripe.com/blog/canonical-log-lines",
    },
    {
      title: "Kubernetes",
      scenario:
        "1.19에서 klog에 구조화 로그 메서드를 넣었습니다. 로그가 전통적으로 비구조화 문자열이라 자동 파싱과 쿼리가 어려웠다고 보고, InfoS와 ErrorS로 메시지와 키, 값을 나눠 남기게 했습니다. 1.19에서 알파로 들어온 --logging-format=json 플래그를 주면 JSON으로도 출력합니다.",
      sourceLabel: "Kubernetes blog: Introducing Structured Logs (2020)",
      sourceUrl:
        "https://kubernetes.io/blog/2020/09/04/kubernetes-1-19-introducing-structured-logs/",
    },
    {
      title: "Google Cloud Logging",
      scenario:
        "구조화 로그 항목은 페이로드를 JSON 객체로 jsonPayload 필드에 저장합니다. 비구조화 항목은 문자열로 textPayload 필드에 저장합니다. logging.googleapis.com/trace, logging.googleapis.com/spanId 같은 특별한 JSON 필드는 로그를 트레이스와 잇는 데 쓰입니다.",
      sourceLabel: "Google Cloud Logging docs: Structured logging",
      sourceUrl: "https://docs.cloud.google.com/logging/docs/structured-logging",
    },
    {
      title: "Uber zap",
      scenario:
        "Go용 구조화, 레벨 로깅 라이브러리입니다. 자체 벤치마크에서 메시지와 필드 10개를 남길 때 zap이 656ns, slog LogAttrs가 2479ns였다고 밝히고, 벤치마크는 가려 들으라고 덧붙입니다.",
      sourceLabel: "GitHub: uber-go/zap",
      sourceUrl: "https://github.com/uber-go/zap",
    },
  ],
  alternatives: [
    {
      name: "로그, 지표, 트레이스",
      slug: "three-pillars",
      reason:
        "구조화 로그는 세 신호 중 로그를 검색하고 집계할 수 있게 하는 방법입니다. OpenTelemetry는 로그 레코드에 TraceId와 SpanId를 넣어 같은 실행 맥락의 로그와 트레이스를 바로 잇는다고 설명합니다.",
    },
    {
      name: "지표 카디널리티",
      slug: "cardinality",
      reason:
        "사용자 ID처럼 값이 많은 정보는 지표 라벨이 아니라 로그 필드로 남깁니다. 이 실행의 user_id는 800가지 값이었고, 로그에서는 필드 하나일 뿐입니다.",
    },
    {
      name: "분산 트레이싱",
      slug: "distributed-tracing",
      reason:
        "request_id는 줄을 잇고, 트레이스는 호출을 잇습니다. 트레이스는 서비스 사이의 호출을 부모와 자식 관계로 묶습니다. OpenTelemetry는 스팬 하나가 구조화 로그처럼 생겼다고 설명합니다.",
    },
  ],
};
