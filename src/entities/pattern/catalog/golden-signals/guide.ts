import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/golden-signals.tsv
// 수치는 research/verify/golden-signals에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, nginx 1.30.8, 다른 컨테이너와 VM을 함께 씀).
export const guide: PatternGuide = {
  origin:
    "Google SRE 책(2016)의 6장 Monitoring Distributed Systems에서 사용자 대면 시스템을 모니터링할 때 지표를 넷만 잴 수 있다면 재라고 꼽은 신호입니다.",
  whenToUse: [
    "사용자 대면 서비스에 처음 모니터링을 붙일 때. Google SRE 책은 네 신호를 모두 재고 하나라도 문제가 되면 사람을 부르면 서비스가 적어도 괜찮게 덮인다고 적습니다. 기록한 로컬 실행에서 처음 세 장애는 지연, 오류, 트래픽을 하나씩만 임계값 위로 올렸고, 포화도는 점진 증가에서만 넘었습니다.",
    "무엇을 페이지로 알릴지 정할 때. 지연과 오류는 사용자가 겪는 증상이라 사람을 부르는 데 씁니다. Prometheus 문서는 지연과 오류율을 스택의 가능한 높은 곳에서 알리고, 용량에 가까워진 것은 당장 사용자 영향은 없어도 사람이 손써야 하는 경우가 많다고 적습니다.",
    "장애가 나기 전에 한계를 알고 싶을 때. 포화도를 가장 먼저 바닥나는 자원으로 잽니다. 기록한 로컬 실행에서 요청을 점점 늘리자 작업자 풀의 사용률이 성공한 요청의 p99보다 12초 먼저 임계값을 넘었습니다.",
  ],
  whenNotToUse: [
    "실패한 요청을 지연에 섞어 한 숫자로 볼 때. Google SRE 책은 빠른 500을 전체 지연에 섞으면 계산이 틀어진다고 적습니다. 기록한 로컬 실행에서 요청 40%가 바로 실패하자 전체 평균 지연은 22.1ms에서 14.0ms로 내려갔습니다.",
    "서버가 센 요청 수로 수요를 잴 때. 서버의 카운터는 끝난 요청만 셉니다. 기록한 로컬 실행에서 서비스가 포화되자 서버가 센 트래픽은 초당 358.2건에서 멈췄고, 부하 생성기는 초당 417건까지 보냈습니다.",
    "서버에 닿지 않는 실패를 잡으려 할 때. 네 신호를 서버 안에서 재면 DNS 오류나 서버 앞단에서 끊긴 요청은 세지 못합니다. Google SRE 책의 Practical Alerting 장은 DNS 오류로 도착하지 못한 질의는 보이지 않는다고 적습니다.",
  ],
  cases: [
    {
      title: "Google SRE: 네 가지 황금 신호",
      scenario:
        "사용자 대면 시스템을 지연, 트래픽, 오류, 포화도로 봅니다. 지연은 성공한 요청과 실패한 요청을 구별하고, 오류는 명시적 실패, 내용이 틀린 암묵적 실패, 정책으로 정한 실패를 셉니다. 포화도는 가장 제약이 큰 자원을 강조하고, 지연 상승이 포화의 앞선 신호인 경우가 많다고 적습니다.",
      sourceLabel: "Google SRE Book: Monitoring Distributed Systems",
      sourceUrl: "https://sre.google/sre-book/monitoring-distributed-systems/",
    },
    {
      title: "Prometheus: 온라인 서비스와 스레드 풀 계측",
      scenario:
        "온라인 서비스의 핵심 지표로 처리한 질의 수, 오류, 지연을 듭니다. 실패를 셀 때는 전체 시도 수를 함께 두라고 합니다. 스레드 풀에는 대기 중인 요청 수, 쓰는 스레드 수, 전체 스레드 수, 처리한 작업 수와 걸린 시간을 재라고 하고, 클라이언트와 서버 양쪽에서 재라고 권합니다.",
      sourceLabel: "Prometheus Docs: Instrumentation",
      sourceUrl: "https://prometheus.io/docs/practices/instrumentation/",
    },
    {
      title: "OpenTelemetry: HTTP 서버 요청 지속 시간",
      scenario:
        "http.server.request.duration 히스토그램에 상태 코드와 error.type 속성을 붙입니다. error.type은 요청이 오류로 끝났을 때만 붙고, 상태 코드가 오류를 뜻하면 그 코드를 문자열로 씁니다. 성공한 요청과 실패한 요청의 지연을 이 속성으로 나눌 수 있습니다.",
      sourceLabel: "OpenTelemetry: Semantic conventions for HTTP metrics",
      sourceUrl: "https://opentelemetry.io/docs/specs/semconv/http/http-metrics/",
    },
    {
      title: "Prometheus: 증상에 알리기",
      scenario:
        "알림은 원인보다 사용자가 겪는 증상에 걸어 잡음을 줄이라고 합니다. 온라인 서비스는 지연과 오류율을 스택의 가능한 높은 곳에서 알리고, 지연 알림은 스택의 한 지점에서만 겁니다. 용량에 가까워진 것은 당장 사용자에게 영향이 없지만 사람이 손써야 하는 경우로 나눕니다.",
      sourceLabel: "Prometheus Docs: Alerting",
      sourceUrl: "https://prometheus.io/docs/practices/alerting/",
    },
  ],
  alternatives: [
    {
      name: "RED 방법",
      slug: "red-method",
      reason:
        "요청을 받는 서비스마다 요청 수, 오류, 소요 시간을 봅니다. 황금 신호는 여기에 포화도를 더합니다.",
    },
    {
      name: "USE 방법",
      slug: "use-method",
      reason:
        "자원마다 사용률, 포화도, 오류를 확인합니다. 포화도를 어느 자원에서 잴지 찾을 때 씁니다.",
    },
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "지연은 평균보다 백분위수로 봅니다. Google SRE 책은 평균 지연이 느린 꼬리를 가린다고 적습니다.",
    },
    {
      name: "블랙박스 모니터링",
      slug: "black-box-monitoring",
      reason:
        "서버 밖에서 사용자처럼 요청해 봅니다. 서버 안에서 잰 네 신호가 보지 못하는, 서버에 닿지 않은 실패를 잡습니다.",
    },
  ],
};
