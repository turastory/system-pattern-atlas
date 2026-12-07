import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/tcp-handshake.tsv
// 기록한 실행: research/verify/tcp-handshake/run.sh (results.tsv), sysctl.conf 확인은 sysctl-check.sh
export const guide: PatternGuide = {
  origin:
    "3방향 핸드셰이크는 1981년 RFC 793의 TCP 명세에 있던 절차입니다. 2022년 RFC 9293이 RFC 793을 대체하며 같은 절차를 다시 정리했습니다.",
  whenToUse: [
    "새 연결에서 첫 요청이 왕복 한 번만큼 늦을 때. 클라이언트는 SYN-ACK을 받아야 데이터를 보낼 수 있어, 새 연결은 요청 전에 왕복 한 번을 씁니다. 기록한 실행에서 왕복 50 ms 네트워크의 요청 하나는 새 연결로 104.2 ms, 열어 둔 연결로 52.3 ms였습니다.",
    "connect() 시간이 RTT가 아니라 1초 단위로 뛸 때. SYN이 버려지면 1초 재전송 타임아웃 뒤에 다시 갑니다. Linux 6.5부터는 기본으로 처음 다섯 번을 1초 간격으로 보낸 뒤 간격을 두 배씩 늘리고, 131초 뒤에 연결을 포기합니다.",
    "연결이 몰릴 때 ListenOverflows가 늘 때. accept 큐가 가득 차면 커널이 SYN과 핸드셰이크의 마지막 ACK를 버립니다. listen()의 backlog는 net.core.somaxconn으로 잘리고, 그 기본값은 Linux 5.4부터 4096, 그 전에는 128이었습니다.",
    "클라이언트에 TIME_WAIT 소켓이 쌓일 때. 연결을 먼저 닫은 쪽은 Linux에서 60초 동안 TIME_WAIT로 남습니다. 같은 서버로 가는 연결은 로컬 포트로 구분되고, 기본 로컬 포트 범위는 32768부터 60999까지입니다.",
  ],
  whenNotToUse: [
    "이미 열린 연결로 요청을 보낼 때. HTTP/1.1은 기본으로 영속 연결을 써서 한 연결로 여러 요청을 보냅니다. 열린 연결의 요청에는 핸드셰이크가 없으므로 지연의 원인을 다른 곳에서 찾습니다.",
    "QUIC(HTTP/3)으로 통신할 때. QUIC은 UDP 데이터그램 위에서 동작하고, 핸드셰이크에서 암호 매개변수와 전송 매개변수를 함께 협상합니다. TCP와 TLS의 핸드셰이크를 차례로 거치는 계산이 맞지 않습니다.",
    "정상 연결이 많아 SYN 큐가 넘칠 때 syncookies에 기대는 것. Linux 문서는 syncookies를 대비책이라 하고, 정상 연결이 많은 서버를 버티게 하는 데 쓰면 안 된다고 합니다. 이때는 tcp_max_syn_backlog 같은 다른 값을 조정하라고 안내합니다.",
  ],
  cases: [
    {
      title: "Cloudflare: SYN 큐와 accept 큐를 넘치게 둔 운영",
      scenario:
        "Cloudflare 서버는 net.core.somaxconn을 16384로 둡니다. accept 큐가 가득 차면 커널이 들어오는 SYN과 마지막 ACK를 버리고 ListenOverflows와 ListenDrops를 올린다고 설명하며, 이를 밀어내기 장치로 봅니다. tcp_abort_on_overflow는 건드리지 않는 편이 낫다고 씁니다.",
      sourceLabel: "Cloudflare Blog: SYN packet handling in the wild (2018)",
      sourceUrl: "https://blog.cloudflare.com/syn-packet-handling-in-the-wild/",
    },
    {
      title: "Linux 5.4: somaxconn 기본값을 128에서 4096으로",
      scenario:
        "listen() backlog의 상한인 SOMAXCONN 기본값이 20년 넘게 128이었고, 너무 작아 많은 운영자가 직접 올려야 했습니다. Google은 15년 넘게 1024를, 뒤에는 4096을 써 왔다고 하며, 이 변경으로 기본값이 4096이 됐습니다.",
      sourceLabel: "Linux commit 19f92a0: net: increase SOMAXCONN to 4096",
      sourceUrl:
        "https://github.com/torvalds/linux/commit/19f92a030ca6d772ab44b22ee6a01378a8cb32d4",
    },
    {
      title: "Google: TCP Fast Open으로 줄인 웹 지연",
      scenario:
        "짧은 웹 전송에서 TCP 핸드셰이크는 지연의 큰 원인입니다. SYN에 데이터를 실어 보내는 TCP Fast Open은 왕복 한 번을 줄여, 트래픽 분석과 에뮬레이션으로 HTTP 트랜잭션 네트워크 지연을 15%, 페이지 로드 시간을 평균 10% 넘게, 경우에 따라 40%까지 줄일 수 있다고 보였습니다.",
      sourceLabel: "Radhakrishnan et al.: TCP Fast Open (CoNEXT 2011)",
      sourceUrl: "https://research.google/pubs/tcp-fast-open/",
    },
    {
      title: "Go net/http: 호스트마다 유휴 연결 2개",
      scenario:
        "Go의 http.Transport는 연결을 재사용하려고 유휴 연결을 남기지만, 호스트마다 남기는 수의 기본값은 2개(DefaultMaxIdleConnsPerHost)입니다. 한 호스트로 가는 동시 요청이 이보다 많으면 요청이 끝난 뒤 2개를 넘는 연결은 닫히고, 다음에 요청이 다시 몰리면 그만큼 새 연결과 핸드셰이크를 거칩니다.",
      sourceLabel: "Go source: net/http/transport.go",
      sourceUrl: "https://github.com/golang/go/blob/master/src/net/http/transport.go",
    },
  ],
  alternatives: [
    {
      name: "TLS 핸드셰이크",
      slug: "tls-handshake",
      reason:
        "TCP 연결이 맺어진 뒤에 시작하는 다음 왕복입니다. HTTPS의 새 연결은 TCP 핸드셰이크에 TLS 1.3은 한 번, TLS 1.2는 두 번의 왕복을 더합니다.",
    },
    {
      name: "HTTP 연결 재사용",
      slug: "http-keep-alive",
      reason:
        "핸드셰이크를 요청 경로에서 빼는 방법입니다. 응답을 받은 연결을 닫지 않고 다음 요청에 써서 왕복 한 번과 TIME_WAIT 소켓을 함께 줄입니다.",
    },
    {
      name: "커넥션 풀링",
      slug: "connection-pooling",
      reason:
        "열어 둔 연결을 미리 모아 두고 요청마다 빌려 씁니다. 요청마다 핸드셰이크를 치르지 않지만 풀 크기만큼 서버 연결을 계속 잡고 있습니다.",
    },
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "연결 수립에 상한을 둡니다. SYN이 버려지면 Linux는 131초 뒤에야 연결을 포기하므로, 연결 타임아웃이 없으면 호출이 그만큼 묶입니다.",
    },
  ],
};
