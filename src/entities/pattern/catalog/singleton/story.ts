import type { SceneId } from "@/entities/pattern/catalog/singleton/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/singleton.tsv
// 기록한 실행: research/verify/singleton/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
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
        term: "싱글턴",
        gloss:
          "클래스의 인스턴스가 하나만 있게 하고, 그 인스턴스에 접근하는 전역 지점을 주는 생성 패턴입니다.",
      },
      {
        term: "지연 초기화",
        gloss:
          "인스턴스를 처음 접근할 때 만들어 저장하고, 그 뒤로는 저장한 것을 돌려주는 방식입니다.",
      },
      {
        term: "데이터 경합",
        gloss:
          "한 메모리 위치에 대한 쓰기가 다른 읽기나 쓰기와 동시에 일어나는 것입니다. Go 메모리 모델의 정의입니다.",
      },
      {
        term: "sync.Once",
        gloss:
          "함수를 정확히 한 번 실행하고, 그 실행이 끝날 때까지 다른 호출을 기다리게 하는 Go 표준 라이브러리 타입입니다.",
      },
      {
        term: "의존성 주입",
        gloss: "필요한 의존 객체를 안에서 만들거나 꺼내지 않고 밖에서 받는 방식입니다.",
        slug: "dependency-injection",
      },
    ],
    chapters: [
      {
        keyword: "요청마다 새 클라이언트",
        title: "요청마다 클라이언트를 새로 만들기",
        scene: "perRequest",
        body: [
          "HTTP 클라이언트나 DB 풀처럼 만들기 비싸고 여러 곳에서 쓰는 객체가 있습니다. 가장 단순한 코드는 필요할 때마다 새로 만드는 것입니다.",
          "이 항목의 기록은 Go httptest 서버에 GET 요청 100번을 차례로 보냈습니다. 요청마다 새 http.Client와 Transport를 만들자 서버가 받은 새 연결은 100개였습니다. Go 문서는 Transport가 기본적으로 연결을 캐시해 재사용한다고 적는데, Transport가 매번 새것이라 [HTTP 연결 재사용](http-keep-alive)이 일어나지 않았습니다.",
          "Microsoft의 .NET 문서도 HttpClient 인스턴스마다 연결 풀이 따로 있고, 요청마다 만들면 요청이 많을 때 사용 가능한 포트가 고갈될 수 있다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "연결을 재사용하려면 클라이언트 하나를 모두가 같이 써야 합니다. 어디서나 같은 인스턴스를 얻게 하려면 어떻게 할까요?",
        },
      },
      {
        keyword: "싱글턴",
        title: "인스턴스 하나를 어디서나 꺼내 쓰기",
        scene: "shared",
        body: [
          "GoF는 **싱글턴**의 의도를 클래스의 인스턴스가 하나만 있게 하고, 그 인스턴스에 접근하는 전역 지점을 주는 것이라고 씁니다. 전역 변수는 객체에 접근하게 해 주지만 여러 개를 만드는 것을 막지 못한다는 점을 동기로 듭니다.",
          "Go에서는 패키지 수준 변수가 이 자리를 맡습니다. net/http의 DefaultClient는 Get, Head, Post가 쓰는 기본 Client이고, 문서는 Client를 필요할 때마다 만들지 말고 재사용하라고, 여러 고루틴이 동시에 써도 안전하다고 적습니다. 같은 실험에서 공유 클라이언트 하나로 보낸 요청 100번은 새 연결 1개를 썼습니다.",
          "GoF 예의 Instance 연산은 **지연 초기화**를 씁니다. 처음 접근할 때 인스턴스를 만들어 저장하고, 그 뒤로는 저장한 것을 돌려줍니다.",
        ],
        note: {
          kind: "limit",
          text: "지연 초기화를 if instance == nil 검사로 쓰면, 여러 고루틴이 처음 접근하는 순간이 겹칠 수 있습니다. 그때는 무슨 일이 생길까요?",
        },
      },
      {
        keyword: "데이터 경합",
        title: "동시에 처음 접근하면 인스턴스가 여럿 생기는 문제",
        scene: "race",
        body: [
          "lab의 lazy 패키지는 instance가 nil이면 새로 만들어 저장합니다. 기록한 실행에서 고루틴 8개를 한꺼번에 풀어 Instance를 부르는 시행을 200번 했고, 190번은 인스턴스가 2개 이상 만들어졌습니다. 고루틴 8개가 모두 자기 인스턴스를 만든 시행도 있었습니다. 생성자 안에서 runtime.Gosched로 양보해 만드는 데 시간이 걸리는 객체를 흉내 내며 경합 구간을 넓혔고, 이 횟수는 실행할 때마다 달라집니다.",
          "Go 메모리 모델은 한 메모리 위치에 대한 쓰기가 다른 읽기나 쓰기와 동시에 일어나는 것을 **데이터 경합**으로 정의합니다. 같은 프로그램을 -race로 빌드해 20번 시행하자 race detector가 DATA RACE 4건을 보고했고, 종료 코드는 66이었습니다. race detector는 실행 중에 실제로 일어난 경합만 찾습니다.",
          "메모리 모델 문서는 동기화 비용을 피하려고 done 플래그를 먼저 읽는 이중 검사 잠금도 틀렸다고 설명합니다. done이 true인 것을 봐도, 그 전에 쓴 값까지 본다는 보장이 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "검사와 생성을 하나의 동기화된 단계로 묶어야 합니다. Go 표준 라이브러리에는 이 일만 하는 타입이 있습니다.",
        },
      },
      {
        keyword: "sync.Once",
        title: "sync.Once로 한 번만 만들기",
        scene: "once",
        body: [
          "**sync.Once**의 Do는 그 Once에서 처음 불릴 때만 함수를 실행하고, 그 함수가 끝나기 전에는 어떤 Do 호출도 돌아오지 않습니다. 메모리 모델은 once.Do(f)에서 f의 완료가 모든 once.Do(f) 호출의 반환보다 먼저 동기화된다고 정합니다. Go 1.21부터는 값을 돌려주는 sync.OnceValue도 있습니다.",
          "lab의 once 패키지는 Instance를 sync.OnceValue로 만들었습니다. 같은 200번 시행에서 인스턴스가 2개 이상 생긴 시행은 0번이었고, -race 빌드도 경합을 보고하지 않았습니다(종료 코드 0). 코드 예시의 테스트는 고루틴 32개가 동시에 Default를 불러도 생성자가 한 번만 도는지 -race -count=10 -cpu 1,2,4로 확인합니다.",
          "문서에는 주의할 점도 있습니다. f가 같은 Once의 Do를 다시 부르면 [교착 상태](deadlock)가 되고, f가 패닉하면 Do는 반환한 것으로 보고 f를 다시 부르지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "인스턴스는 하나가 되었지만, 그 인스턴스를 쓰는 함수의 시그니처에는 의존이 드러나지 않습니다. 테스트가 그 인스턴스의 상태를 바꾸면 어떻게 될까요?",
        },
      },
      {
        keyword: "숨은 전역 상태",
        title: "테스트 결과가 실행 순서에 따라 갈리는 문제",
        scene: "order",
        body: [
          "lab의 checkout 코드는 싱글턴 flags 저장소에서 new-checkout 플래그를 읽습니다. 테스트 셋 중 하나는 플래그를 켜고 새 흐름을 확인하고, 둘은 기본값을 가정합니다. 셋을 하나씩 돌리면 모두 통과했고, 함께 돌리면 파일 순서상 마지막 테스트가 실패했습니다. 앞 테스트가 켠 플래그가 같은 인스턴스에 남았기 때문입니다.",
          "go test -shuffle은 테스트 실행 순서를 섞고, 사용한 시드를 보고해 다시 재현할 수 있게 합니다. 시드 1부터 20까지 돌리자 12개에서 실패했습니다.",
          "Miško Hevery는 2008년 Google Testing Blog에서 방향이 반대인 증상을 적었습니다. 그의 예에서는 테스트가 묶음에서는 돌지만 혼자서는 NullPointerException을 냅니다. 그는 싱글턴이 전역 상태일 뿐이라 객체가 API에 선언하지 않은 것을 몰래 얻게 한다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "문제는 인스턴스가 하나라는 사실보다 그것을 전역에서 꺼내 쓰는 방식입니다. 그렇다면 인스턴스는 하나만 만들되, 쓰는 쪽에 넘겨 주면 어떨까요?",
        },
      },
      {
        keyword: "의존성 주입",
        title: "하나만 만들어 쓰는 쪽에 넘겨 주기",
        scene: "injected",
        body: [
          "**의존성 주입**은 필요한 객체를 안에서 꺼내지 않고 밖에서 받습니다. lab의 injectedcheckout은 flags 저장소를 필드로 받고, 테스트는 각자 NewStore()로 새 저장소를 만들어 넘깁니다. 같은 테스트 셋은 함께 돌려도, -shuffle 시드 20개 모두에서도 통과했습니다.",
          "Hevery가 권한 고침도 같습니다. API가 의존을 선언하면 만드는 순서가 코드에 드러나고, 참조를 명시적으로 넘기면 한 테스트가 묶음의 다른 테스트를 실패시킬 수 없다고 씁니다.",
          "이 항목의 설정 예시는 golangci-lint의 gochecknoglobals와 gochecknoinits를 켭니다. 기록한 실행에서 싱글턴 저장소를 둔 패키지는 1건이 걸렸고, 저장소를 주입받는 패키지는 0건이었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Singleton",
        gloss:
          "A creational pattern that ensures a class has only one instance and provides a global point of access to it.",
      },
      {
        term: "Lazy initialization",
        gloss:
          "Creating the instance and storing it the first time it is accessed, then returning the stored one.",
      },
      {
        term: "Data race",
        gloss:
          "A write to a memory location happening concurrently with another read or write to that location. The Go memory model's definition.",
      },
      {
        term: "sync.Once",
        gloss:
          "A Go standard library type that runs a function exactly once and makes other calls wait until that run returns.",
      },
      {
        term: "Dependency injection",
        gloss:
          "Receiving the objects a piece of code needs from outside instead of creating or fetching them inside.",
        slug: "dependency-injection",
      },
    ],
    chapters: [
      {
        keyword: "A new client per request",
        title: "Build a new client for every request",
        scene: "perRequest",
        body: [
          "Some objects are expensive to build and used from many places, like an HTTP client or a database pool. The simplest code builds a new one whenever it needs one.",
          "The recorded runs for this entry sent 100 sequential GET requests to a Go httptest server. With a new http.Client and Transport per request, the server accepted 100 new connections. The Go docs say a Transport caches connections for future re-use by default; with a new Transport every time, no [connection reuse](http-keep-alive) happened.",
          "Microsoft's .NET docs say the same of HttpClient: each instance uses its own connection pool, and creating one per request can exhaust the available ports when the request rate is high.",
        ],
        note: {
          kind: "limit",
          text: "To reuse connections, everyone has to share one client. How can every caller get the same instance?",
        },
      },
      {
        keyword: "Singleton",
        title: "Fetch one instance from anywhere",
        scene: "shared",
        body: [
          "GoF give the intent of the **singleton** as ensuring a class only has one instance and providing a global point of access to it. Their motivation: a global variable makes an object accessible, but it doesn't keep you from instantiating multiple objects.",
          "In Go a package-level variable takes this place. net/http's DefaultClient is the default Client used by Get, Head and Post, and the docs say Clients should be reused instead of created as needed and are safe for concurrent use by multiple goroutines. In the same experiment, 100 requests through one shared client used 1 new connection.",
          "The Instance operation in the GoF example uses **lazy initialization**: it creates the instance and stores it the first time it is accessed, then returns the stored one.",
        ],
        note: {
          kind: "limit",
          text: "Written as an if instance == nil check, lazy initialization lets the first accesses of several goroutines overlap. What happens then?",
        },
      },
      {
        keyword: "Data race",
        title: "Concurrent first access builds several instances",
        scene: "race",
        body: [
          "The lab's lazy package builds and stores the instance when it is nil. It ran 200 trials of releasing 8 goroutines at once to call Instance, and in the recorded run 190 built 2 or more instances. In some trials all 8 goroutines built their own. The constructor yields with runtime.Gosched to stand in for an object that takes a while to build, which widens the race window, and the count changes from run to run.",
          "The Go memory model defines a **data race** as a write to a memory location happening concurrently with another read or write to that location. Built with -race and run for 20 trials, the same program got 4 DATA RACE reports from the race detector and exited with code 66. The race detector only finds races that actually happen at run time.",
          "The memory model document also explains why double-checked locking, reading a done flag first to avoid the cost of synchronization, is wrong: observing done as true doesn't guarantee observing the values written before it.",
        ],
        note: {
          kind: "limit",
          text: "The check and the creation have to become one synchronized step. Go's standard library has a type that does only that.",
        },
      },
      {
        keyword: "sync.Once",
        title: "Build it once with sync.Once",
        scene: "once",
        body: [
          "**sync.Once**'s Do calls the function only the first time Do is called for that Once, and no call to Do returns until that function returns. The memory model states that the completion of f in once.Do(f) is synchronized before the return of any call of once.Do(f). Since Go 1.21 there is also sync.OnceValue, which returns a value.",
          "The lab's once package builds Instance with sync.OnceValue. In the same 200 trials, 0 built more than one instance, and the -race build reported no race (exit code 0). The code example's test checks with -race -count=10 -cpu 1,2,4 that the constructor runs once when 32 goroutines call Default at the same time.",
          "The docs also have warnings: if f calls Do on the same Once, it [deadlocks](deadlock), and if f panics, Do considers it to have returned and doesn't call f again.",
        ],
        note: {
          kind: "cost",
          text: "There is one instance now, but the signatures of the functions that use it don't show the dependency. What happens when a test changes the instance's state?",
        },
      },
      {
        keyword: "Hidden global state",
        title: "Test results that depend on the order",
        scene: "order",
        body: [
          "The lab's checkout code reads the new-checkout flag from a singleton flags store. One of three tests turns the flag on and checks the new flow; the other two assume the default. Run one at a time, all three passed. Run together, the last test in file order failed, because the flag the earlier test turned on stayed in the same instance.",
          "go test -shuffle randomizes the order tests run in and reports the seed so a run can be repeated. Over seeds 1 to 20, 12 failed.",
          "Miško Hevery described the reverse of this symptom on the Google Testing Blog in 2008: in his example a test only works as part of the suite and throws a NullPointerException in isolation. He writes that singletons are nothing more than global state that lets objects secretly get hold of things not declared in their APIs.",
        ],
        note: {
          kind: "limit",
          text: "The trouble is less that there is one instance than that it is fetched from global scope. So what if one instance were built and handed to the code that uses it?",
        },
      },
      {
        keyword: "Dependency injection",
        title: "Build one and hand it to its users",
        scene: "injected",
        body: [
          "With **dependency injection**, code receives the objects it needs from outside instead of fetching them inside. The lab's injectedcheckout takes the flags store as a field, and each test builds a new store with NewStore() and passes it in. The same tests passed together and under all 20 -shuffle seeds.",
          "Hevery's fix is the same: when an API declares its dependencies, the order of construction shows in the code, and with explicit reference passing one test can't cause another in the suite to fail.",
          "This entry's config example turns on golangci-lint's gochecknoglobals and gochecknoinits. In the recorded run the package holding the singleton store got 1 issue, and the package that receives the store got 0.",
        ],
      },
    ],
  },
};
