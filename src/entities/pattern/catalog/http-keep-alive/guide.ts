import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/http-keep-alive.tsv
// 수치는 research/verify/http-keep-alive에서 한 머신의 Docker로 기록한 로컬 실행입니다. 운영 트래픽이
// 아니라, netem으로 루프백 패킷마다 25ms를 더한(왕복 50ms) 컨테이너 안의 Go 클라이언트와 백엔드,
// 같은 네트워크 네임스페이스의 nginx 1.30.8로 만든 실행입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "같은 서버에 요청을 이어서 보낼 때. 새 연결은 요청 앞에 TCP 핸드셰이크 왕복을, HTTPS면 TLS 핸드셰이크 왕복을 더 냅니다. 기록한 로컬 실행에서 왕복 50ms일 때 요청마다 새 연결을 연 GET의 지연 중앙값은 HTTP 102ms, HTTPS 154ms였고, 연결 하나를 재사용하면 첫 요청 뒤로 둘 다 51ms였습니다.",
    "프록시가 백엔드로 요청을 넘길 때. 클라이언트와 프록시 사이를 재사용해도 프록시와 백엔드 사이는 따로 연결을 엽니다. nginx는 1.29.7부터 upstream keepalive가 기본으로 켜져 있고, 그 전에는 keepalive와 HTTP/1.1을 직접 설정해야 했습니다. 기록한 로컬 실행에서 요청 20개에 백엔드 연결은 keepalive 0일 때 20개, keepalive 16일 때 1개였습니다.",
    "동시 요청이 많은 클라이언트일 때. Go의 http.Transport는 호스트마다 유휴 연결을 DefaultMaxIdleConnsPerHost(2)개만 남기므로, 그보다 많이 동시에 보내면 응답마다 연결을 닫고 다시 엽니다. 기록한 로컬 실행에서 고루틴 16개가 GET 25개씩 보내자 백엔드가 받은 연결은 기본값에서 202개, MaxIdleConnsPerHost 16에서 16개였습니다. 기본값 쪽 연결 수는 같은 조건으로 다시 돌릴 때마다 달랐습니다.",
  ],
  whenNotToUse: [
    "클라이언트가 서버보다 유휴 연결을 오래 쥘 때. RFC 9112는 어느 쪽이든 연결을 언제든 닫을 수 있고, 서버가 유휴 연결을 닫는 순간 클라이언트가 새 요청을 보내기 시작할 수 있다고 적습니다. 기록한 로컬 실행에서 nginx keepalive_timeout 1s에 IdleConnTimeout 90s인 Go 클라이언트가 유휴 900ms에서 1100ms 사이에 보낸 POST 41개 중 6개가 실패했습니다. AWS는 ALB 뒤 애플리케이션의 유휴 타임아웃을 로드 밸런서보다 길게 두라고 권합니다.",
    "실패한 요청을 다시 보낼 수 없을 때. Go는 재사용한 연결에서 난 네트워크 오류를 멱등 요청(GET, HEAD, OPTIONS, TRACE, Idempotency-Key 헤더가 있는 요청)에만 다시 보냅니다. RFC 9110은 클라이언트가 멱등이 아닌 요청을 자동으로 재시도하지 말라고(SHOULD NOT) 적습니다. 기록한 로컬 실행에서 같은 조건의 GET은 10번 다시 보내져 모두 성공했고, POST는 오류가 그대로 났습니다.",
    "요청 간격이 유휴 타임아웃보다 길 때. 재사용할 연결이 남아 있지 않아 매번 핸드셰이크를 다시 냅니다. 기록한 로컬 실행에서 IdleConnTimeout 500ms 클라이언트는 요청 42개가 모두 새 연결을 열었습니다. 첫 요청 뒤로는 매번 900ms 이상 쉬었습니다.",
  ],
  cases: [
    {
      title: "AWS Application Load Balancer",
      scenario:
        "ALB의 유휴 타임아웃은 기본 60초입니다. AWS는 애플리케이션의 유휴 타임아웃을 이보다 길게 두라고 권합니다. 애플리케이션이 먼저 연결을 닫으면 ALB가 닫힌 줄 모르고 그 연결로 요청을 보내 클라이언트에 502를 줄 수 있기 때문입니다. ALB는 여러 클라이언트의 요청을 대상과의 백엔드 연결 하나로 보내기도 합니다(connection multiplexing).",
      sourceLabel: "Elastic Load Balancing: Edit attributes for your Application Load Balancer",
      sourceUrl:
        "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html",
    },
    {
      title: "nginx upstream keepalive",
      scenario:
        "keepalive는 워커마다 캐시에 남길 백엔드 유휴 연결 수입니다. 전체 연결 수를 제한하지는 않습니다. 1.29.7부터 기본값 keepalive 32 local로 켜져 있고, 그 전에는 HTTP/1.1과 빈 Connection 헤더를 함께 설정해야 했습니다.",
      sourceLabel: "nginx: ngx_http_upstream_module, keepalive",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_upstream_module.html#keepalive",
    },
    {
      title: "Go net/http Transport",
      scenario:
        "DefaultTransport는 호스트마다 유휴 연결을 2개까지 둡니다. 전체로는 100개까지 두고, 90초 동안 쉰 연결은 닫습니다. 재사용한 연결에서 네트워크 오류가 나면 멱등 요청이고 본문을 다시 만들 수 있을 때만 요청을 다시 보냅니다.",
      sourceLabel: "Go net/http package",
      sourceUrl: "https://pkg.go.dev/net/http#Transport",
    },
    {
      title: "Node.js http",
      scenario:
        "Node.js 19부터 http.globalAgent는 keep-alive를 켭니다. 소켓 타임아웃은 5초입니다. 서버의 keepAliveTimeout 기본값도 5초이고, ECONNRESET을 줄이려고 소켓은 그보다 1초 더 열어 둡니다. 타임아웃을 둔 에이전트는 서버가 보낸 Keep-Alive: timeout 값에서 1초를 뺀 시간이 더 짧으면 그때 소켓을 닫습니다.",
      sourceLabel: "Node.js docs: HTTP",
      sourceUrl: "https://nodejs.org/api/http.html",
    },
    {
      title: "Envoy",
      scenario:
        "연결의 유휴 타임아웃 idle_timeout은 지정하지 않으면 1시간입니다. max_requests_per_connection으로 연결 하나가 처리할 요청 수를 제한할 수 있고, 1로 두면 keep-alive를 끈 것과 같습니다.",
      sourceLabel: "Envoy docs: HttpProtocolOptions",
      sourceUrl: "https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/core/v3/protocol.proto",
    },
  ],
  alternatives: [
    {
      name: "커넥션 풀링",
      slug: "connection-pooling",
      reason:
        "HTTP 클라이언트의 연결 풀은 keep-alive 연결을 모아 두고 다시 빌려줍니다. 풀 크기가 동시 요청 수보다 작으면 연결을 닫고 다시 여는 일이 반복됩니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "재사용한 연결이 닫혀 실패한 요청은 다시 보내면 대개 성공합니다. Go는 멱등 요청만 자동으로 다시 보내고, 나머지는 호출하는 쪽이 재시도할지 정해야 합니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "POST도 Idempotency-Key 헤더를 붙이면 Go가 멱등 요청으로 봅니다. 본문을 다시 만들 수 있으면(GetBody) 재사용한 연결의 오류 뒤에 다시 보냅니다. 서버가 그 키로 중복을 걸러야 두 번 처리되지 않습니다.",
    },
    {
      name: "TCP 핸드셰이크",
      slug: "tcp-handshake",
      reason:
        "keep-alive가 아끼는 비용입니다. 연결을 재사용하면 요청마다 TCP 핸드셰이크 왕복을 다시 치르지 않습니다.",
    },
  ],
};
