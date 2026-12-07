import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/tls-handshake.tsv
// 기록한 실행과 nginx -t 확인: research/verify/tls-handshake/run.sh (results.tsv, nginx-access.log)
export const guide: PatternGuide = {
  origin:
    "TLS 1.2는 2008년 RFC 5246, TLS 1.3은 2018년 RFC 8446으로 정의됐습니다. RFC 8446은 0-RTT 모드를 더해 일부 애플리케이션 데이터에서 연결 수립의 왕복 한 번을 줄이는 대신 일부 보안 속성을 내준다고 씁니다.",
  whenToUse: [
    "HTTPS 새 연결의 첫 응답이 왕복 서너 번만큼 늦을 때. TCP 핸드셰이크 뒤에 TLS 1.2는 왕복 두 번, TLS 1.3은 한 번을 더 씁니다. 기록한 실행에서 왕복 50 ms 네트워크의 첫 응답은 TLS 1.2 새 연결이 210.9 ms, TLS 1.3이 159.7 ms였습니다.",
    "TLS 1.2를 받는 서버에서 재연결이 잦을 때. 세션 ID 캐시나 세션 티켓으로 재개하면 왕복이 두 번에서 한 번으로 줄어듭니다. nginx는 ssl_session_cache로 세션을 저장하고 ssl_session_tickets(기본 on)로 티켓 재개를 받습니다.",
    "재방문 요청의 첫 응답에서 왕복 한 번까지 줄여야 할 때. TLS 1.3의 0-RTT는 첫 메시지에 요청을 실어 보냅니다. 재전송될 수 있으므로 두 번 실행돼도 괜찮은 요청에만 쓰고, 나머지는 425(Too Early)로 거절합니다.",
  ],
  whenNotToUse: [
    "요청이 이미 열린 연결로 갈 때. 연결을 재사용하면 TCP와 TLS 핸드셰이크가 모두 없습니다. 기록한 실행에서 열린 연결의 요청은 53.3 ms로 왕복 한 번이었습니다.",
    "결제나 주문처럼 두 번 실행되면 안 되는 요청을 0-RTT로 받을 때. RFC 8446은 0-RTT 데이터에 연결 사이의 재전송 방지 보장이 없다고 합니다. nginx는 OpenSSL의 재전송 방지를 끄므로, 같은 early data가 두 번 받아들여질 수 있습니다.",
    "TLS 1.3에서 세션 재개로 왕복을 줄이려 할 때. TLS 1.3의 PSK 재개는 인증서와 서명을 건너뛰지만 왕복은 여전히 한 번입니다. 기록한 실행에서 TLS 1.3 재개(105.6 ms)와 새 연결(107.7 ms)의 TLS 완료 시간은 거의 같았습니다.",
  ],
  cases: [
    {
      title: "Cloudflare: GET만 받은 0-RTT",
      scenario:
        "Cloudflare는 0-RTT 요청이 재전송 공격에 취약하다고 보고, 쿼리 매개변수 없는 GET 요청만 0-RTT로 처리했습니다. 원본 서버가 반복을 알아챌 수 있게 0-RTT 요청에 PSK binder에서 만든 Cf-0rtt-Unique 헤더를 붙였습니다.",
      sourceLabel: "Cloudflare Blog: Introducing Zero Round Trip Time Resumption (2017)",
      sourceUrl: "https://blog.cloudflare.com/introducing-0-rtt/",
    },
    {
      title: "Facebook: Fizz와 early data 재전송 캐시",
      scenario:
        "Facebook은 TLS 1.3 라이브러리 Fizz를 배포해 인터넷 트래픽의 50% 넘게를 TLS 1.3으로 보호했습니다. early data는 공격자가 쉽게 재전송할 수 있으므로 허용 목록에 있는 요청만 early data로 보내고, 로드 밸런서 옆에 재전송 캐시를 둬 반복된 데이터를 거절합니다.",
      sourceLabel: "Engineering at Meta: Deploying TLS 1.3 at scale with Fizz (2018)",
      sourceUrl: "https://engineering.fb.com/2018/08/06/security/fizz/",
    },
    {
      title: "nginx: early data의 재전송 방지는 애플리케이션 몫",
      scenario:
        "nginx의 ssl_early_data는 기본으로 꺼져 있고, 켜면 early data로 온 요청이 재전송 공격을 받을 수 있다고 문서에 적혀 있습니다. OpenSSL 내장 재전송 방지는 세션 재개를 방해해 꺼져 있으므로, $ssl_early_data를 Early-Data 헤더로 넘겨 백엔드가 판단하게 합니다.",
      sourceLabel: "nginx docs: ngx_http_ssl_module, ssl_early_data",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_early_data",
    },
  ],
  alternatives: [
    {
      name: "TCP 핸드셰이크",
      slug: "tcp-handshake",
      reason:
        "TLS 핸드셰이크 앞에 오는 왕복입니다. TCP 위의 TLS는 TCP 연결이 맺어진 뒤에 ClientHello를 보내므로, 새 연결의 왕복 수는 둘을 더한 값입니다.",
    },
    {
      name: "HTTP 연결 재사용",
      slug: "http-keep-alive",
      reason:
        "핸드셰이크를 요청 경로에서 아예 뺍니다. 열린 TLS 연결로 다음 요청을 보내면 TCP와 TLS 왕복이 모두 사라집니다.",
    },
    {
      name: "커넥션 풀링",
      slug: "connection-pooling",
      reason:
        "핸드셰이크를 마친 연결을 모아 두고 요청마다 빌려 씁니다. TLS 연결을 맺는 비용이 풀을 채울 때 한 번만 듭니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "같은 요청이 두 번 와도 결과가 한 번만 생기게 합니다. RFC 8446은 0-RTT 데이터를 받는 애플리케이션이 재전송에 안전해야 하고, 그 최소 조건이 멱등이라고 합니다.",
    },
  ],
};
