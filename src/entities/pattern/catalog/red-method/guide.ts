import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/red-method.tsv
// 수치는 research/verify/red-method에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (Prometheus 3.8.0이 client_golang v1.25.0으로 계측한 Go 서비스를 2초마다 수집).
export const guide: PatternGuide = {
  origin:
    "Tom Wilkie가 Weaveworks에서 마이크로서비스를 위한 모니터링 방법으로 만들었고(Grafana 블로그는 2015년이라고 적습니다), 2017년 Weaveworks 블로그에 정리했습니다. 이름은 Brendan Gregg의 USE 방법에서 따왔고, 내용은 Google SRE의 네 가지 황금 신호에서 배운 것이라고 밝힙니다.",
  whenToUse: [
    "요청을 받아 바로 응답하는 서비스를 볼 때. Prometheus 문서는 온라인 서비스의 핵심 지표로 처리한 요청 수, 오류, 지연을 듭니다. Grafana 문서는 RED가 서비스, 특히 마이크로서비스 환경에 가장 잘 맞는다고 적습니다.",
    "증상에 알림을 걸 때. Grafana 문서는 원인보다 증상에 알림을 거는 것이 좋은 방법이라 알림은 RED 대시보드에서 걸라고 합니다. 기록한 로컬 실행에서 search 라우트가 요청의 5%를 실패하는 동안 서비스 프로세스의 CPU는 6.1%를 넘지 않았습니다.",
    "서비스가 많아 모두 같은 화면으로 보고 싶을 때. Tom Wilkie는 서비스마다 같은 지표를 두면 운영팀을 늘리기 쉽다고 말합니다. 라우트 라벨을 붙이면 문제가 난 라우트도 바로 보입니다. 기록한 로컬 실행에서 search의 5xx 비율은 5.2%였고, 라우트를 모두 합친 비율은 1.6%였습니다.",
  ],
  whenNotToUse: [
    "배치 작업처럼 요청이 없는 일을 볼 때. Prometheus 문서는 배치 작업의 핵심 지표가 마지막으로 성공한 시각이라고 합니다. 오프라인 처리는 단계마다 들어온 항목, 처리 중인 항목, 마지막 처리 시각, 내보낸 항목을 셉니다.",
    "자원이 차오르는 것을 미리 알아야 할 때. RED는 포화도를 보지 않습니다. 기록한 로컬 실행에서 checkout 뒤의 큐에 134건이 쌓이는 동안 checkout의 p99는 21ms였고 오류는 없었습니다. Google SRE 책은 포화도를 네 번째 신호로 둡니다.",
    "모든 라우트를 합친 숫자만 볼 때. 한 라우트의 문제가 다른 라우트의 정상 요청에 묻힙니다. 기록한 로컬 실행에서 cart의 p99가 350ms일 때 라우트를 합친 p99는 59ms였습니다.",
    "성공과 실패의 지연을 한 분포로 볼 때. Google SRE 책은 성공한 요청과 실패한 요청의 지연을 나눠 보라고 합니다. 빠르게 끝난 실패가 지연을 낮춰 보이게 할 수 있기 때문입니다.",
  ],
  cases: [
    {
      title: "Grafana: 대시보드 모범 사례",
      scenario:
        "관찰 방법을 대상에 따라 나눕니다. RED(초당 요청 수, 실패한 요청 수, 요청 시간의 분포)는 서비스, 특히 마이크로서비스에, USE는 CPU, 메모리, 네트워크 장치 같은 하드웨어 자원에 맞춥니다. 증상에 알림을 걸어야 하므로 알림은 RED 대시보드에서 겁니다.",
      sourceLabel: "Grafana Docs: Grafana dashboard best practices",
      sourceUrl:
        "https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/",
    },
    {
      title: "OpenTelemetry HTTP 지표 의미 규약",
      scenario:
        "서버 요청 시간을 히스토그램 http.server.request.duration(초 단위)으로 기록합니다. http.route는 정적 경로와 자리표시자로 된 낮은 카디널리티 값이어야 하고, 응답 상태 코드와 error.type을 속성으로 붙입니다. 권장 버킷 경계는 5ms에서 10초까지입니다.",
      sourceLabel: "OpenTelemetry: Semantic conventions for HTTP metrics",
      sourceUrl: "https://opentelemetry.io/docs/specs/semconv/http/http-metrics/",
    },
    {
      title: "Linkerd 프록시 지표",
      scenario:
        "프록시가 요청마다 지표를 냅니다. 받은 요청을 세는 request_total, classification 라벨로 성공과 실패를 나눈 response_total, 첫 바이트까지의 시간을 담은 히스토그램 response_latency_ms입니다. 성공과 실패는 gRPC 상태 코드가 있으면 그것으로, 없으면 HTTP 상태 코드로 나눕니다.",
      sourceLabel: "Linkerd Docs: Proxy Metrics",
      sourceUrl: "https://linkerd.io/docs/reference/proxy-metrics/",
    },
    {
      title: "Google SRE: 네 가지 황금 신호",
      scenario:
        "사용자 대면 시스템에서 지표를 넷만 잴 수 있다면 지연, 트래픽, 오류, 포화도를 봅니다. 성공한 요청과 실패한 요청의 지연은 나눠 봅니다. 포화도는 가장 제약된 자원을 중심으로 보고, 많은 시스템이 사용률 100% 전에 느려지므로 사용률 목표를 둡니다.",
      sourceLabel: "Google SRE Book: Monitoring Distributed Systems",
      sourceUrl: "https://sre.google/sre-book/monitoring-distributed-systems/",
    },
  ],
  alternatives: [
    {
      name: "USE 방법",
      slug: "use-method",
      reason:
        "같은 시스템을 자원 쪽에서 봅니다. Tom Wilkie는 USE와 RED를 같은 시스템을 보는 두 관점이라고 하며 함께 쓰라고 권합니다. Grafana 문서는 USE가 문제의 원인을 알려 준다고 적습니다.",
    },
    {
      name: "네 가지 황금 신호",
      slug: "golden-signals",
      reason:
        "RED에 포화도를 더합니다. Google SRE 책은 사용자 대면 시스템에서 지표를 넷만 잴 수 있다면 지연, 트래픽, 오류, 포화도를 보라고 합니다.",
    },
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "Duration은 평균보다 백분위수로 읽습니다. 기록한 로컬 실행에서 cart의 평균 소요 시간은 22.9ms였지만 p99는 350ms였습니다.",
    },
  ],
};
