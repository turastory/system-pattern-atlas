import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/timeout.tsv
// Envoy 설정은 research/verify/timeout/run.sh가 envoy --mode validate(v1.36.4)로 확인했습니다.
export const guide: PatternGuide = {
  whenToUse: [
    "네트워크 너머를 부르는 모든 호출에 겁니다. 상대가 멈추면 호출하는 쪽의 스레드와 연결이 응답을 기다리며 묶이고, 새 요청을 받을 자원이 바닥납니다. 시뮬레이션에서 timeout과 per_try_timeout을 끄면 워커가 다 차고 새 요청이 거절됩니다.",
    "연결과 응답 대기를 따로 제한할 때 씁니다. 연결 타임아웃은 TCP 연결과 TLS 핸드셰이크만 재고, 요청 타임아웃은 응답을 기다리는 시간을 잽니다. AWS Builders' Library도 두 가지를 모두 둔다고 설명합니다. 연결 타임아웃이 짧으면 응답하지 않는 호스트를 빨리 포기하고 다른 시도로 넘어갑니다.",
    "재시도를 하면서 전체 대기 시간에 상한이 필요할 때 씁니다. 시도마다 타임아웃을 두고, 재시도와 백오프까지 합친 전체 시간에도 타임아웃을 하나 더 둡니다. Envoy에서는 per_try_timeout과 route timeout이 이 둘입니다.",
  ],
  whenNotToUse: [
    "스트리밍이나 큰 업로드에는 전체 시간 상한이 맞지 않습니다. 오래 걸리는 것이 정상이므로, 진행이 멈춘 시간만 재는 유휴 타임아웃을 씁니다. Envoy는 요청 전체를 받는 시간의 상한(request_timeout)을 스트리밍과 맞지 않아 기본으로 끄고, stream_idle_timeout(기본 5분)과 per_try_idle_timeout을 둡니다.",
    "인터넷 너머 클라이언트에는 서버 쪽 백분위를 그대로 쓰지 않습니다. AWS Builders' Library는 네트워크 지연이 큰 클라이언트에는 하위 서비스 지연 백분위로 값을 고르는 방법이 맞지 않는다고 말합니다.",
    "여러 층을 거치는 호출에 층마다 고정 값만 두면 부족합니다. 위 층이 이미 포기한 요청을 아래 층이 계속 처리할 수 있습니다. 처음 요청의 남은 시간을 넘기는 데드라인 전파를 함께 씁니다.",
  ],
  tradeoffs: [
    "기본값은 제품마다 다르므로 명시합니다. Go의 http.DefaultClient와 http.Get은 전체 타임아웃이 없습니다. Envoy route timeout은 15초지만, Istio는 HTTP 요청 타임아웃을 기본으로 끕니다. Envoy connect_timeout 기본값은 5초, Go DefaultTransport의 연결 타임아웃은 30초, TLS 핸드셰이크 타임아웃은 10초입니다.",
  ],
  cases: [
    {
      title: "Amazon: 지연 백분위로 정하는 타임아웃",
      scenario:
        "Amazon은 원격 호출마다 연결 타임아웃과 요청 타임아웃을 둡니다. 허용할 거짓 타임아웃 비율을 0.1%로 정하면 하위 서비스 지연의 p99.9를 타임아웃으로 씁니다.",
      sourceLabel: "AWS Builders' Library: Timeouts, retries, and backoff with jitter",
      sourceUrl:
        "https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter",
    },
    {
      title: "Cloudflare: Go net/http 타임아웃 가이드",
      scenario:
        "인터넷에 노출한 Go 서버와 클라이언트에 net/http 타임아웃을 단계별로 거는 방법을 정리했습니다. 타임아웃이 없는 서버에서는 느리거나 사라진 클라이언트가 파일 디스크립터를 새게 하고, http.Get 같은 함수는 타임아웃 없는 클라이언트를 써서 인터넷에서 쓰기 위험합니다.",
      sourceLabel: "Cloudflare Blog: The complete guide to Go net/http timeouts",
      sourceUrl: "https://blog.cloudflare.com/the-complete-guide-to-golang-net-http-timeouts/",
    },
    {
      title: "Stripe Node.js 라이브러리",
      scenario:
        "결제 API를 부르는 클라이언트가 요청마다 기본 80초 타임아웃과 기본 1회 재시도를 둡니다. 재시도가 결제를 두 번 만들지 않도록 필요한 곳에 멱등 키를 붙입니다.",
      sourceLabel: "GitHub: stripe/stripe-node README",
      sourceUrl: "https://github.com/stripe/stripe-node",
    },
    {
      title: "Istio 문서: 서비스 경로에 요청 타임아웃 걸기 (문서 예시)",
      scenario:
        "기본으로 꺼진 HTTP 요청 타임아웃을 VirtualService 경로의 timeout 필드로 켭니다. 예시는 reviews 서비스 경로에 0.5초를 겁니다.",
      sourceLabel: "Istio Docs: Request Timeouts",
      sourceUrl: "https://istio.io/latest/docs/tasks/traffic-management/request-timeouts/",
    },
  ],
  alternatives: [
    {
      name: "데드라인 전파",
      slug: "deadline-propagation",
      reason:
        "호출이 여러 층을 거칠 때. 처음 요청에 건 타임아웃을 남은 시간으로 바꿔 하위 호출에 넘깁니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "타임아웃으로 끊은 시도가 일시적 실패일 때. 시도별 타임아웃과 전체 예산 안에서만 다시 보냅니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "타임아웃이 계속 이어질 때. 실패가 쌓이면 타임아웃까지 기다리지 않고 바로 실패시킵니다.",
    },
    {
      name: "헤지 요청",
      reason:
        "꼬리 지연을 줄이고 싶을 때. 타임아웃을 기다리지 않고 느린 요청에 사본을 하나 더 보냅니다.",
    },
  ],
};
