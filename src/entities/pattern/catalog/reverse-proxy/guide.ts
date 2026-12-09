import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/reverse-proxy.tsv
// 수치는 research/verify/reverse-proxy에서 한 머신의 Docker로 기록한 로컬 실행입니다. 운영 트래픽이
// 아니라 nginx 1.30.8 뒤에 Go 백엔드 두 개(app-a, app-b)를 둔 실행입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "여러 백엔드를 주소 하나 뒤에 둘 때. 클라이언트는 프록시만 알고, 프록시가 호스트와 경로를 보고 넘길 서버를 고릅니다. nginx 문서는 부하를 여러 서버에 나누고, 여러 사이트의 콘텐츠를 한곳에서 보여 주는 데 프록시를 쓴다고 적습니다. 기록한 로컬 실행에서 HTTPS 요청 12개 중 shop.example/api/ 4개는 app-a로, 나머지 8개는 app-b로 갔습니다.",
    "TLS를 한곳에서 끝낼 때. 인증서와 TLS 설정을 프록시에만 두고 백엔드는 평문 HTTP로 받습니다. 원래 요청이 HTTPS였는지는 X-Forwarded-Proto나 Forwarded의 proto로 전합니다. 기록한 로컬 실행에서 TLS는 nginx에서 끝났고, 백엔드는 12번 모두 X-Forwarded-Proto: https를 받았습니다.",
    "느린 클라이언트에게서 백엔드를 풀어 줘야 할 때. nginx는 기본으로 백엔드 응답을 버퍼에 받아 두고 클라이언트가 받는 동안 들고 있습니다. 문서는 응답을 클라이언트에 동기로 넘기면 느린 클라이언트가 백엔드의 시간을 허비한다고 적습니다. 기록한 로컬 실행에서 8MiB 응답을 느리게 읽는 클라이언트에 app-a가 쓰기를 붙잡힌 시간은 버퍼링이 켜졌을 때 4ms, 꺼졌을 때 1727ms였습니다.",
  ],
  whenNotToUse: [
    "클라이언트가 프록시를 거치지 않고 백엔드에 닿을 수 있을 때. 백엔드가 프록시를 믿고 X-Forwarded-For로 주소를 정하는데 클라이언트가 직접 붙으면 그 헤더는 전부 클라이언트가 쓴 값입니다. MDN은 서버에 인터넷에서 바로 접속할 수 있으면 X-Forwarded-For의 어느 부분도 보안 용도로 믿을 수 없다고 적습니다.",
    "X-Forwarded-For의 맨 왼쪽 값으로 주소를 정할 때. 그 값은 클라이언트가 지어 보낼 수 있습니다. 기록한 로컬 실행에서 클라이언트가 X-Forwarded-For: 203.0.113.7을 보내자 nginx는 그 뒤에 실제 주소를 붙였고, 맨 왼쪽 값은 지어낸 주소였습니다. 신뢰하는 프록시 수만큼 오른쪽에서 세어야 합니다.",
    "멱등이 아닌 요청을 다음 서버로 자동 재시도하게 할 때. RFC 9110은 프록시가 멱등이 아닌 요청을 자동으로 재시도하면 안 된다고(MUST NOT) 적습니다. 기록한 로컬 실행에서 proxy_next_upstream에 non_idempotent를 더하자, 1초를 넘긴 app-a와 넘겨받은 app-b가 같은 POST를 둘 다 실행했습니다.",
  ],
  cases: [
    {
      title: "AWS Application Load Balancer",
      scenario:
        "X-Forwarded-For 처리 방식을 append(기본), preserve, remove 중에서 고릅니다. append는 클라이언트 주소를 기존 헤더 뒤에 붙이거나 새로 만듭니다. 문서는 네트워크 안에서 제대로 보호된 시스템이 붙인 항목만 믿을 수 있다고 적습니다.",
      sourceLabel: "Elastic Load Balancing: HTTP headers and Application Load Balancers",
      sourceUrl:
        "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html",
    },
    {
      title: "Google Cloud Application Load Balancer",
      scenario:
        "X-Forwarded-For 끝에 클라이언트 주소와 로드 밸런서 주소 두 개를 붙입니다. 그 앞에 있는 값은 클라이언트가 보낸 것이라 로드 밸런서가 검증하지 않고, 뒤의 두 주소만 믿을 수 있습니다.",
      sourceLabel: "Google Cloud: External Application Load Balancer overview",
      sourceUrl: "https://docs.cloud.google.com/load-balancing/docs/https",
    },
    {
      title: "Cloudflare",
      scenario:
        "원본 서버에 방문자 주소를 CF-Connecting-IP 헤더로 넘깁니다. 요청에 X-Forwarded-For가 이미 있으면 Cloudflare에 접속한 주소를 그 뒤에 붙입니다. 로그와 애플리케이션은 X-Forwarded-For 대신 CF-Connecting-IP나 True-Client-IP를 보라고 권합니다.",
      sourceLabel: "Cloudflare docs: Cloudflare HTTP headers",
      sourceUrl: "https://developers.cloudflare.com/fundamentals/reference/http-headers/",
    },
    {
      title: "Envoy",
      scenario:
        "엣지 프록시로 둘 때는 use_remote_address를 켭니다. 그러면 TCP 상대 주소를 X-Forwarded-For에 붙입니다. 앞에 신뢰하는 프록시가 있으면 xff_num_trusted_hops로 그 수만큼 오른쪽에서 세어 클라이언트 주소를 정합니다.",
      sourceLabel: "Envoy docs: HTTP header manipulation, x-forwarded-for",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_conn_man/headers#x-forwarded-for",
    },
    {
      title: "Go httputil.ReverseProxy",
      scenario:
        "Rewrite 함수를 쓰면 들어온 전달 헤더를 지우고 시작합니다. ReverseProxy가 Forwarded와 X-Forwarded 헤더를 지운 뒤 Rewrite를 부르고, SetXForwarded가 클라이언트 주소로 X-Forwarded-For를 다시 씁니다. 예전 방식인 Director는 들어온 헤더를 그대로 두어 주소 위조를 허용할 수 있어 지원 중단됐습니다.",
      sourceLabel: "Go net/http/httputil package",
      sourceUrl: "https://pkg.go.dev/net/http/httputil#ReverseProxy",
    },
  ],
  alternatives: [
    {
      name: "콘텐츠 전송 네트워크",
      slug: "cdn",
      reason:
        "응답 캐시를 둔 리버스 프록시를 사용자 가까이 여러 곳에 둔 것입니다. CloudFront 엣지는 캐시에 없는 객체를 원본에 요청해 받은 응답을 사용자에게 전하고 캐시에 넣습니다.",
    },
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "프록시가 실패한 서버를 잠시 빼려면 서버 상태를 알아야 합니다. nginx는 요청이 실패하면 그 서버를 fail_timeout(기본 10초) 동안 쓰지 않습니다. 기본 max_fails는 1입니다.",
    },
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "proxy_read_timeout은 프록시가 백엔드를 기다리는 상한입니다. 상한이 지나면 nginx는 504로 답하고 백엔드 연결을 닫을 뿐이라, 백엔드가 연결이 끊긴 것을 확인하지 않으면 처리를 이어갑니다.",
    },
    {
      name: "L4와 L7 로드 밸런서",
      slug: "l4-l7-load-balancer",
      reason:
        "L7 로드 밸런서는 HTTP 요청을 보고 대상을 고르는 리버스 프록시입니다. AWS ALB는 리스너 규칙으로 대상 그룹을 고르고 X-Forwarded-For를 붙이고, L4인 NLB는 TCP 연결 하나를 연결이 끝날 때까지 한 대상에 보냅니다.",
    },
    {
      name: "API 게이트웨이",
      slug: "api-gateway",
      reason:
        "백엔드 앞의 입구라는 점은 같고, API를 위한 기능을 더 얹습니다. Amazon API Gateway는 트래픽 관리, 인가와 접근 제어, 모니터링, API 버전 관리를 맡는다고 적습니다.",
    },
  ],
};
