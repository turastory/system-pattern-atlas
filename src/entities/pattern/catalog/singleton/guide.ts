import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/singleton.tsv
// 실행 기록: research/verify/singleton (Go 1.26.0, golangci-lint 2.15.0, Apple M4 Pro 한 대;
// evidence/verify/singleton)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 생성 패턴의 하나로 정리했습니다. 의도는 클래스의 인스턴스가 하나만 있게 하고, 그 인스턴스에 접근하는 전역 지점을 주는 것입니다.",
  whenToUse: [
    "만들기 비싼 객체를 프로세스 전체가 함께 써야 할 때. 이 항목의 기록에서 요청마다 새 http.Client를 만들면 요청 100번에 새 연결 100개가 생겼고, 공유 클라이언트 하나는 1개를 썼습니다. .NET 문서도 HttpClient를 static이나 싱글턴 인스턴스로 두라고 권합니다.",
    "인스턴스가 정확히 하나여야 하고 잘 알려진 지점에서 접근해야 할 때. GoF가 드는 적용 조건입니다. Go에서는 sync.OnceValue로 만든 패키지 수준 함수가 이 지점이 되고, 여러 고루틴이 동시에 불러도 생성자는 한 번만 돕니다.",
    "실행 환경을 재사용하는 서버리스 함수에서 클라이언트를 한 번만 초기화할 때. AWS는 SDK 클라이언트와 DB 연결을 Lambda 핸들러 밖에서 초기화해, 같은 인스턴스가 처리하는 다음 호출에서 재사용하라고 권합니다.",
  ],
  whenNotToUse: [
    "테스트마다 다른 상태가 필요할 때. 이 항목의 기록에서 싱글턴 플래그 저장소를 읽는 테스트 셋은 하나씩은 모두 통과했지만, 함께 돌리면 1개가 실패했고 -shuffle 시드 20개 중 12개에서 실패했습니다. 저장소를 주입한 같은 테스트는 모두 통과했습니다.",
    "nil 검사로 지연 초기화를 직접 짤 때. 이 항목의 기록에서 고루틴 8개가 동시에 처음 접근하자 200번 중 190번 인스턴스가 2개 이상 생겼고, -race는 DATA RACE를 보고했습니다. Go에서는 sync.Once나 sync.OnceValue를 씁니다.",
    "요청이나 사용자마다 달라야 하는 데이터를 담을 때. AWS는 호출 사이의 데이터 유출을 막으려면 실행 환경에 사용자 데이터나 이벤트를 저장하지 말라고 적습니다. 프로세스에 하나뿐인 인스턴스는 모든 요청이 같이 봅니다.",
  ],
  cases: [
    {
      title: "Go net/http: DefaultClient",
      scenario:
        "net/http의 DefaultClient는 Get, Head, Post가 쓰는 기본 Client입니다. 문서는 Client의 Transport가 캐시한 TCP 연결 같은 내부 상태를 가지므로 Client를 필요할 때마다 만들지 말고 재사용하라고, Client는 여러 고루틴이 동시에 써도 안전하다고 적습니다.",
      sourceLabel: "Go standard library: net/http",
      sourceUrl: "https://pkg.go.dev/net/http#Client",
    },
    {
      title: ".NET: HttpClient를 static이나 싱글턴으로",
      scenario:
        "HttpClient 인스턴스는 각자 연결 풀을 가지고, 요청마다 만들고 버리면 요청이 많을 때 사용 가능한 포트가 고갈될 수 있습니다. .NET 문서는 static이나 싱글턴 HttpClient를 두고 PooledConnectionLifetime을 설정해 DNS 변경도 반영하라고 권합니다.",
      sourceLabel: "Microsoft Learn: HttpClient guidelines for .NET",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines",
    },
    {
      title: "AWS Lambda: 핸들러 밖에서 한 번 초기화",
      scenario:
        "Lambda 함수는 실행 환경 재사용을 활용해 SDK 클라이언트와 DB 연결을 핸들러 밖에서 초기화하고, 같은 인스턴스가 처리하는 다음 호출에서 재사용합니다. 같은 문서는 호출 사이의 데이터 유출을 막기 위해 실행 환경에 사용자 데이터를 저장하지 말라고 적습니다.",
      sourceLabel: "AWS Lambda: Best practices",
      sourceUrl: "https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html",
    },
  ],
  alternatives: [
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "대신 씁니다. 인스턴스는 하나만 만들되 전역 접근 대신 쓰는 쪽에 넘겨 공유하고, 테스트에서는 다른 인스턴스로 바꿔 끼웁니다.",
    },
    {
      name: "부적절한 인스턴스 생성",
      slug: "improper-instantiation",
      reason:
        "막습니다. 한 번 만들어 공유해야 할 클라이언트를 요청마다 새로 만드는 반패턴이고, 이 항목의 기록에서는 요청 100번에 새 연결 100개가 생겼습니다.",
    },
    {
      name: "불안정한 테스트",
      slug: "flaky-test",
      reason:
        "원인이 됩니다. 싱글턴의 상태가 테스트 사이에 남아 실행 순서에 따라 결과가 달라집니다.",
    },
    {
      name: "커넥션 풀링",
      slug: "connection-pooling",
      reason:
        "함께 씁니다. 연결 풀은 인스턴스마다 따로 생기므로, 풀을 가진 클라이언트를 프로세스에 하나 두어야 연결이 재사용됩니다.",
    },
  ],
};
