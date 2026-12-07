import type { SceneId } from "@/entities/pattern/catalog/reverse-proxy/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/reverse-proxy.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/reverse-proxy에서 한 머신의 Docker로 기록한 로컬 실행입니다.
// 운영 트래픽이 아니라 nginx 1.30.8 뒤에 Go 백엔드 두 개(app-a, app-b)를 둔 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "TLS 종료",
        gloss: "TLS 연결을 프록시에서 끝내고, 뒤의 서버에는 평문 HTTP로 넘기는 일입니다.",
      },
      {
        term: "X-Forwarded-For",
        gloss:
          "요청이 거친 프록시들이 자기가 본 클라이언트 주소를 차례로 덧붙이는 사실상 표준 헤더입니다.",
      },
      {
        term: "Forwarded",
        gloss: "RFC 7239가 정한 표준 헤더로, for, by, proto, host로 프록시가 본 정보를 넘깁니다.",
      },
      {
        term: "proxy_buffering",
        gloss: "nginx가 백엔드 응답을 버퍼에 받아 두었다가 클라이언트에 넘길지 정하는 설정입니다.",
      },
      {
        term: "proxy_read_timeout",
        gloss: "nginx가 백엔드에서 연속된 두 번의 읽기 사이에 기다리는 최대 시간입니다.",
      },
      {
        term: "proxy_next_upstream",
        gloss: "어떤 실패에서 요청을 upstream의 다음 서버로 넘길지 정하는 nginx 설정입니다.",
      },
    ],
    chapters: [
      {
        keyword: "리버스 프록시",
        title: "주소 하나로 받아 뒤의 서버에 나눠 주기",
        scene: "route",
        body: [
          "리버스 프록시는 클라이언트 요청을 받아 뒤의 서버에 보내고, 받은 응답을 클라이언트에 돌려줍니다. 클라이언트는 프록시 주소 하나만 압니다. nginx는 server_name으로 Host를, location으로 경로를 보고 proxy_pass로 넘길 곳을 정합니다.",
          "이 페이지의 장면은 운영 트래픽이 아니라 한 머신의 Docker에서 기록한 로컬 실행입니다. nginx 1.30.8 뒤에 Go 백엔드 app-a와 app-b를 두고, shop.example과 img.example로 HTTPS 요청 12개를 보냈습니다. shop.example/api/ 요청 4개는 app-a로, 나머지 8개는 app-b로 갔습니다.",
          "TLS는 nginx에서 끝났습니다. 이것이 **TLS 종료**입니다. 백엔드는 평문 HTTP로 받았고, 원래 요청이 HTTPS였다는 사실은 nginx가 붙인 X-Forwarded-Proto: https로 알았습니다.",
        ],
        note: {
          kind: "limit",
          text: "이제 백엔드의 TCP 상대는 클라이언트가 아니라 프록시입니다. 백엔드는 클라이언트 주소를 어떻게 알까요?",
        },
      },
      {
        keyword: "X-Forwarded-For",
        title: "클라이언트 주소를 헤더로 넘기기",
        scene: "client-ip",
        body: [
          "프록시는 자기가 본 클라이언트 주소를 **X-Forwarded-For**에 덧붙여 넘깁니다. nginx의 $proxy_add_x_forwarded_for는 클라이언트가 보낸 X-Forwarded-For 뒤에 $remote_addr를 쉼표로 붙인 값입니다. RFC 7239는 이런 비표준 헤더를 대신할 **Forwarded** 헤더를 표준으로 정했고, for, by, proto, host를 담습니다.",
          "첫 요청에서 app-a의 TCP 상대는 nginx(172.20.0.5)였고, X-Forwarded-For는 클라이언트 주소 172.20.0.4 하나였습니다. 두 번째 요청에서 클라이언트가 X-Forwarded-For: 203.0.113.7을 지어 보내자 백엔드는 203.0.113.7,172.20.0.4를 받았습니다. 맨 왼쪽 값을 믿으면 지어낸 주소가 클라이언트가 됩니다.",
          "믿을 수 있는 값은 신뢰하는 프록시가 붙인 것뿐입니다. MDN은 오른쪽부터 신뢰하는 프록시를 건너뛰며 찾고, 프록시가 하나면 맨 오른쪽 값을 쓰라고 적습니다. 이 페이지의 ClientIP는 그렇게 세어 두 요청 모두 172.20.0.4를 돌려줬습니다. nginx realip 모듈의 real_ip_recursive와 Envoy의 xff_num_trusted_hops도 오른쪽에서 셉니다.",
        ],
        note: {
          kind: "limit",
          text: "요청 쪽은 헤더로 해결했습니다. 그런데 응답을 받는 클라이언트가 느리면 백엔드는 그동안 무엇을 할까요?",
        },
      },
      {
        keyword: "proxy_buffering",
        title: "느린 클라이언트 대신 응답 받아 두기",
        scene: "buffer",
        body: [
          "nginx는 **proxy_buffering**이 기본으로 켜져 있습니다. 켜져 있으면 백엔드 응답을 최대한 빨리 받아 버퍼에 담고, 메모리에 다 들어가지 않으면 일부를 임시 파일에 씁니다. 끄면 받는 대로 클라이언트에 넘기고 응답 전체를 읽으려 하지 않습니다. nginx 문서는 느린 클라이언트에 응답을 동기로 넘기면 백엔드의 시간을 허비한다고 적습니다.",
          "8MiB 응답을 16KiB씩 8ms마다 읽는 클라이언트에 보냈습니다. 클라이언트는 두 경우 모두 약 4.9초에 걸쳐 받았습니다. 버퍼링이 켜져 있을 때 app-a는 4ms 만에 응답을 다 썼고, 끄자 1727ms 동안 쓰기를 붙잡고 있었습니다.",
        ],
        note: {
          kind: "cost",
          text: "그 대신 nginx가 응답을 클라이언트가 다 받을 때까지 메모리와 임시 파일에 들고 있습니다. 그렇다면 반대로 백엔드가 늦게 답하면 프록시는 얼마나 기다릴까요?",
        },
      },
      {
        keyword: "proxy_read_timeout",
        title: "늦는 백엔드를 끊고 504로 답하기",
        scene: "timeout",
        body: [
          "nginx **proxy_read_timeout**(기본 60s)은 백엔드에서 연속된 두 번의 읽기 사이에 기다리는 시간입니다. 응답 전체에 걸리는 시간의 상한이 아닙니다. 그동안 아무것도 오지 않으면 nginx는 백엔드 연결을 닫습니다.",
          "app-a가 3초 걸리는 GET에 proxy_read_timeout 1s를 두었습니다. 클라이언트는 1005ms에 504를 받았습니다. app-a는 그 뒤로도 처리를 이어가 3003ms에 끝냈습니다. app-a는 연결이 끊겼는지 확인하지 않았습니다. 프록시의 [타임아웃](timeout)은 클라이언트를 풀어 줄 뿐, 백엔드가 스스로 멈추지 않으면 일은 계속됩니다.",
        ],
        note: {
          kind: "limit",
          text: "upstream에 서버가 여럿이면 504 대신 다른 서버로 다시 보내면 어떨까요?",
        },
      },
      {
        keyword: "proxy_next_upstream",
        title: "다음 서버로 다시 보내기와 POST",
        scene: "retry",
        body: [
          "nginx **proxy_next_upstream**(기본 error timeout)은 연결 오류나 타임아웃이 난 요청을 upstream의 다음 서버로 넘깁니다. 클라이언트에 아직 아무것도 보내지 않았을 때만 넘길 수 있습니다. 1.9.13부터 POST, LOCK, PATCH처럼 멱등이 아닌 요청은 한 서버에 보낸 뒤에는 넘기지 않고, non_idempotent를 더해야 넘깁니다.",
          "app-a가 3초, app-b가 50ms 걸리는 upstream에 요청을 하나씩 보냈습니다. GET은 app-a를 1초 기다린 뒤 app-b로 넘어가 1054ms에 200을 받았습니다. POST는 넘어가지 않아 1002ms에 504였지만, app-a는 그 POST를 끝까지 실행했습니다. non_idempotent를 더한 POST는 app-b가 200으로 답했고, app-a와 app-b가 같은 POST를 두 번 실행했습니다.",
          "RFC 9110은 프록시가 멱등이 아닌 요청을 자동으로 재시도하면 안 된다고(MUST NOT) 적습니다. 504를 받은 POST도 실행됐을 수 있으니, 클라이언트가 [재시도](retry)해도 안전하려면 서버가 [멱등 키](idempotency-key)로 중복을 걸러야 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "TLS termination",
        gloss:
          "Ending the TLS connection at the proxy and passing requests to the servers behind it as plain HTTP.",
      },
      {
        term: "X-Forwarded-For",
        gloss:
          "A de facto standard header to which each proxy on the way appends the client address it saw.",
      },
      {
        term: "Forwarded",
        gloss:
          "The header standardized in RFC 7239; its for, by, proto and host parameters carry what a proxy saw.",
      },
      {
        term: "proxy_buffering",
        gloss:
          "The nginx setting that decides whether a backend response is buffered before it goes to the client.",
      },
      {
        term: "proxy_read_timeout",
        gloss: "How long nginx waits between two successive reads from the backend.",
      },
      {
        term: "proxy_next_upstream",
        gloss:
          "The nginx setting for which failures pass a request on to the next server in the upstream.",
      },
    ],
    chapters: [
      {
        keyword: "reverse proxy",
        title: "One address in front, servers behind it",
        scene: "route",
        body: [
          "A reverse proxy receives a client's request, sends it to a server behind it, and returns the response to the client. Clients know only the proxy's address. nginx matches the Host with server_name and the path with location, and proxy_pass names where the request goes.",
          "The scenes on this page are local runs recorded with Docker on one machine, not production traffic. nginx 1.30.8 sat in front of two Go backends, app-a and app-b, and got 12 HTTPS requests for shop.example and img.example. The 4 requests for shop.example/api/ went to app-a, the other 8 to app-b.",
          "TLS ended at nginx; that is **TLS termination**. The backends received plain HTTP and learned that the original request used HTTPS from the X-Forwarded-Proto: https header nginx added.",
        ],
        note: {
          kind: "limit",
          text: "The backend's TCP peer is now the proxy, not the client. How does the backend learn the client's address?",
        },
      },
      {
        keyword: "X-Forwarded-For",
        title: "Pass the client address in a header",
        scene: "client-ip",
        body: [
          "A proxy appends the client address it saw to **X-Forwarded-For**. nginx's $proxy_add_x_forwarded_for is the client's X-Forwarded-For with $remote_addr appended after a comma. RFC 7239 standardized the **Forwarded** header in place of such non-standard headers, with for, by, proto and host.",
          "On the first request, app-a's TCP peer was nginx (172.20.0.5) and X-Forwarded-For held only the client address, 172.20.0.4. On the second, the client made up X-Forwarded-For: 203.0.113.7 and the backend received 203.0.113.7,172.20.0.4. A backend that trusts the leftmost value takes the made-up address for the client.",
          "Only the values a trusted proxy added can be trusted. MDN says to search from the rightmost, skipping trusted proxies, and to use the rightmost address when there is a single proxy. The page's ClientIP counts that way and returned 172.20.0.4 for both requests. nginx's realip module with real_ip_recursive and Envoy's xff_num_trusted_hops also count from the right.",
        ],
        note: {
          kind: "limit",
          text: "That settles the request side. But if the client receiving the response is slow, what does the backend do in the meantime?",
        },
      },
      {
        keyword: "proxy_buffering",
        title: "Take the response on behalf of a slow client",
        scene: "buffer",
        body: [
          "nginx has **proxy_buffering** on by default. Then it receives the backend's response as soon as possible into buffers, and writes part of it to a temporary file if it does not fit in memory. When off, it passes the response to the client as it arrives and does not try to read the whole response. The nginx docs say passing a response synchronously to slow clients can waste the proxied server's time.",
          "An 8 MiB response went to a client reading 16 KiB every 8 ms. Both times the client took about 4.9 seconds. With buffering on, app-a finished writing the response in 4 ms; with it off, the write held app-a for 1727 ms.",
        ],
        note: {
          kind: "cost",
          text: "In exchange, nginx holds the response in memory and temporary files until the client has it all. And the other way round: when the backend answers late, how long does the proxy wait?",
        },
      },
      {
        keyword: "proxy_read_timeout",
        title: "Cut off a late backend with a 504",
        scene: "timeout",
        body: [
          "nginx **proxy_read_timeout** (default 60s) is how long it waits between two successive reads from the backend; it is not a limit on the whole response. If nothing arrives in that time, nginx closes the backend connection.",
          "A GET that app-a takes 3 seconds for ran with proxy_read_timeout 1s. The client got a 504 at 1005 ms. app-a kept working and finished at 3003 ms. app-a did not check whether the connection had closed. A proxy [timeout](timeout) frees the client; the backend's work goes on unless the backend stops it.",
        ],
        note: {
          kind: "limit",
          text: "With several servers in the upstream, why not send the request to another one instead of a 504?",
        },
      },
      {
        keyword: "proxy_next_upstream",
        title: "Pass to the next server, and POST",
        scene: "retry",
        body: [
          "nginx **proxy_next_upstream** (default error timeout) passes a request that met a connection error or timeout to the next server in the upstream. That is possible only if nothing has been sent to the client yet. Since 1.9.13, a request with a non-idempotent method such as POST, LOCK or PATCH is not passed on once it was sent to a server, unless non_idempotent is added.",
          "One request at a time went to an upstream where app-a takes 3 seconds and app-b 50 ms. The GET waited 1 second on app-a, moved to app-b and got a 200 at 1054 ms. The POST was not passed on and got a 504 at 1002 ms, yet app-a ran it to the end. With non_idempotent, app-b answered the POST with a 200, and app-a and app-b both ran it.",
          "RFC 9110 says a proxy MUST NOT automatically retry non-idempotent requests. A POST that got a 504 may still have run, so for a client [retry](retry) to be safe, the server has to drop duplicates by an [idempotency key](idempotency-key).",
        ],
      },
    ],
  },
};
