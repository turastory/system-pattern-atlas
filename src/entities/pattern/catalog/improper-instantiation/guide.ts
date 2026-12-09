import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/improper-instantiation.tsv
// 수치는 research/verify/improper-instantiation에서 한 머신으로 기록한 로컬 실행입니다
// (Apple M4 Pro, go1.26.0, 127.0.0.1의 httptest 서버, netstat, go test -bench; Docker 없음).
export const guide: PatternGuide = {
  whenToUse: [
    "핸들러나 요청 처리 함수 안에서 클라이언트를 만들 때. Go net/http 문서는 Transport가 캐시한 TCP 연결을 가지므로 Client를 필요할 때마다 만들지 말고 재사용하라고 씁니다. 기록한 로컬 실행에서 요청 1,000개에 요청마다 새 클라이언트를 만들자 서버가 새 연결 1,000개를 받았고, 끝난 뒤에도 모두 열려 있었습니다.",
    "부하가 오를수록 소켓, 포트, 파일 핸들 고갈 오류가 늘 때. Azure 아키텍처 센터는 처리량 감소나 오류 증가와 함께 자원 고갈 예외, 메모리와 GC 증가가 보이면 이 안티패턴을 의심하라고 씁니다. 기록한 로컬 실행에서 요청마다 연결을 닫은 경우에도 netstat에 클라이언트 쪽 TIME_WAIT 소켓 1,000개가 남았습니다.",
    "TLS처럼 연결을 여는 비용이 큰 서비스를 부를 때. 요청마다 새 연결이면 그 비용을 요청마다 냅니다. 기록한 로컬 실행에서 TLS 요청 하나가 요청마다 새 클라이언트로 1.52ms, 공유 클라이언트로 54µs였습니다.",
  ],
  whenNotToUse: [
    "클래스가 공유하도록 설계되지 않았을 때. Azure는 공유할 수 없는(스레드 안전하지 않은) 클래스에는 이 안티패턴이 해당하지 않는다고 씁니다. 여러 요청이 나눠 쓰는 객체는 반드시 스레드 안전해야 합니다.",
    "공유를 연결 하나를 오래 붙잡는 것으로 읽을 때. Azure는 데이터베이스 연결처럼 귀한 자원은 붙잡아 두지 말라고 씁니다. 공유할 것은 연결 하나가 아니라 상한을 둔 풀이고, pgx는 풀의 최대 연결 수를 pool_max_conns로 정합니다.",
    "클라이언트만 공유하면 끝났다고 볼 때. 동시 요청이 유휴 연결 상한보다 많으면 공유 클라이언트도 연결을 닫고 다시 엽니다. 기록한 로컬 실행에서 고루틴 50개가 기본값(MaxIdleConnsPerHost 2)의 공유 클라이언트로 요청 1,000개를 보내자 새 연결이 121개에서 262개였고, 64로 늘리자 50개에서 61개였습니다.",
  ],
  cases: [
    {
      title: "Azure 아키텍처 센터: 요청마다 HttpClient",
      scenario:
        "요청마다 만든 HttpClient가 부하 테스트에서 소켓을 고갈시켰습니다. 문서는 요청마다 HttpClient를 만드는 예제가 부하가 높으면 웹 서버의 소켓을 고갈시켜 SocketException을 낼 수 있다고 씁니다. 동시 사용자 100명까지 올린 부하 테스트에서 초당 요청 수는 사용자 약 30명에서 더 오르지 않고 HTTP 500 오류가 났고, 텔레메트리는 소켓 자원 고갈을 원인으로 보여 줬습니다. 공유 인스턴스로 고친 뒤에는 초당 최대 500 요청까지 처리했고 평균 응답 시간이 절반이 됐습니다.",
      sourceLabel: "Azure Architecture Center: Improper Instantiation antipattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/antipatterns/improper-instantiation/",
    },
    {
      title: ".NET HttpClient 사용 지침",
      scenario:
        "HttpClient를 요청마다 만들고 버리지 말라고 권합니다. 인스턴스마다 커넥션 풀이 있어, 요청률이 높으면 운영체제의 사용 가능한 포트가 고갈될 수 있습니다. 오래 사는 클라이언트는 연결을 만들 때만 DNS를 확인하므로, 정적이거나 싱글턴인 HttpClient에 PooledConnectionLifetime을 두거나 IHttpClientFactory가 만드는 짧게 사는 클라이언트를 쓰라고 권합니다.",
      sourceLabel: "Microsoft Learn: Guidelines for using HttpClient",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines",
    },
    {
      title: "AWS Lambda: 실행 환경 재사용",
      scenario:
        "SDK 클라이언트와 DB 연결을 핸들러 밖에서 초기화합니다. 같은 실행 환경에서 처리되는 다음 호출이 그 자원을 재사용할 수 있습니다. 같은 문서는 실행 환경에 사용자 데이터나 보안과 관련된 정보를 저장하지 말라고 덧붙입니다.",
      sourceLabel: "AWS Lambda Developer Guide: Best practices",
      sourceUrl: "https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html",
    },
    {
      title: "Cloud Run functions: 전역 변수로 객체 재사용",
      scenario:
        "API 클라이언트 객체를 전역 범위에 캐시합니다. 실행 환경이 다음 호출에 다시 쓰이는 경우가 많아, 전역 범위에 둔 값은 다음 호출에서 재사용될 수 있습니다. 네트워크 연결, 라이브러리 참조, API 클라이언트 객체를 전역 범위에 캐시하는 것이 특히 중요하다고 씁니다. 다음 호출까지 상태가 남는다는 보장은 없습니다.",
      sourceLabel: "Google Cloud: Cloud Run functions best practices",
      sourceUrl: "https://docs.cloud.google.com/run/docs/tips/functions-best-practices",
    },
  ],
  alternatives: [
    {
      name: "싱글턴",
      slug: "singleton",
      reason:
        "HTTP 클라이언트나 DB 풀을 프로세스에 하나만 두고 공유합니다. Go에서는 sync.OnceValue로 처음 쓸 때 한 번만 만들 수 있습니다.",
    },
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "시작할 때 하나 만든 클라이언트를 쓰는 쪽에 넘깁니다. 전역 변수로 꺼내 쓰는 것보다 테스트에서 바꾸기 쉽습니다.",
    },
    {
      name: "커넥션 풀링",
      slug: "connection-pooling",
      reason:
        "요청마다 연결을 새로 만들지 않고 만든 연결을 빌려 씁니다. 풀은 클라이언트 안에 있으므로 클라이언트를 공유해야 풀도 공유됩니다.",
    },
    {
      name: "HTTP 연결 재사용",
      slug: "http-keep-alive",
      reason:
        "응답 뒤에도 연결을 열어 두어 다음 요청이 핸드셰이크 없이 씁니다. 요청마다 새 클라이언트를 만들면 열어 둔 연결을 다음 요청이 찾지 못합니다.",
    },
    {
      name: "커넥션 풀 고갈",
      slug: "connection-pool-exhaustion",
      reason:
        "풀이 상한까지 차서 요청이 연결을 기다리는 장애입니다. 요청마다 풀을 새로 만들면 풀마다 둔 상한이 프로세스 전체를 막지 못합니다.",
    },
  ],
};
