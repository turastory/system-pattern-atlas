import type { SceneId } from "@/entities/pattern/catalog/strategy/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/strategy.tsv
// 기록한 실행: research/verify/strategy/run.sh (results.tsv, recordedRuns.ts)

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
        term: "지수 백오프",
        gloss: "재시도할 때마다 대기 시간을 배수로 늘리는 방식입니다.",
        slug: "exponential-backoff",
      },
      {
        term: "전략",
        gloss:
          "알고리즘군을 정의하고 각각을 캡슐화해, 쓰는 쪽을 바꾸지 않고 서로 바꿔 쓸 수 있게 하는 행동 패턴입니다.",
      },
      {
        term: "컨텍스트",
        gloss: "전략 인터페이스로만 알고리즘을 부르는 쪽입니다. lab에서는 재시도 루프입니다.",
      },
      {
        term: "레지스트리",
        gloss: "설정에 적힌 이름을 그 전략을 만드는 코드에 잇는 표입니다.",
      },
      {
        term: "부하 분산 알고리즘",
        gloss: "요청을 받을 서버를 고르는 규칙입니다. gRPC는 이를 이름으로 고르는 정책으로 둡니다.",
        slug: "lb-algorithms",
      },
    ],
    chapters: [
      {
        keyword: "조건문 분기",
        title: "정책 이름에 따라 switch로 나누기",
        scene: "switch",
        body: [
          "[재시도](retry)는 실패한 호출을 다시 보내기 전에 기다립니다. 얼마나 기다릴지는 설정에 적힌 정책 이름으로 정합니다. 가장 쉬운 길은 정책 이름이 필요한 함수마다 switch를 두는 것입니다.",
          "이 항목의 기록은 Go로 작은 재시도 lab을 만들고 go/parser로 셌습니다. 대기 시간을 계산하는 Delay, 설정을 검사하는 Validate, 로그와 지표에 남길 이름을 만드는 Describe가 각자 정책 이름으로 switch를 했습니다. switch는 3곳, constant와 linear의 case는 모두 6개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "정책 하나의 코드가 세 함수에 흩어져 있습니다. 새 정책을 더하면 어떻게 될까요?",
        },
      },
      {
        keyword: "새 정책 추가",
        title: "정책 하나를 더하면 세 함수와 테스트를 고치는 문제",
        scene: "addSwitch",
        body: [
          "실패할 때마다 대기를 배수로 늘리는 **지수 백오프**를 exponential 정책으로 더했습니다. 기록한 실행에서 기존 파일 7개(코드 4개, 테스트 3개)가 바뀌었고, 24줄이 늘고 2줄이 줄었습니다. case는 6개에서 9개가 됐습니다.",
          "GoF는 알고리즘이 클라이언트의 일부이면 새 알고리즘을 더하거나 기존 것을 바꾸기 어렵다고 적고, 조건문이 많은 코드는 전략 패턴이 필요하다는 신호인 경우가 많다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "새 정책을 검토하려면 세 함수의 case를 모두 봐야 합니다. 그렇다면 정책마다 코드를 한곳에 모으고, 쓰는 쪽은 공통 인터페이스만 부르게 하면 어떨까요? 이것이 **전략**입니다.",
        },
      },
      {
        keyword: "전략",
        title: "정책마다 타입을 두고 인터페이스로 부르기",
        scene: "strategy",
        body: [
          "GoF의 **전략**은 알고리즘군을 정의하고 각각을 캡슐화해 서로 바꿔 쓸 수 있게 합니다. 알고리즘을 쓰는 쪽은 **컨텍스트**이고, 컨텍스트는 전략 인터페이스로만 알고리즘을 부릅니다. lab에서는 Policy 인터페이스가 Delay와 String을 갖고, constant와 linear가 각자의 파일에서 이를 구현합니다. 재시도 루프 retry.Do는 Delay만 부릅니다.",
          "같은 exponential 정책을 더하자 기존 파일은 backoff.go 1개만 바뀌었습니다(+4 -2, 설정 필드와 레지스트리 항목). exponential.go와 그 테스트, 새 파일 2개가 생겼습니다. 기존 테스트 파일은 바뀌지 않았고, 테스트 케이스는 7개에서 9개가 됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "타입과 파일이 늘었고, 더한 줄도 56줄로 switch 쪽 24줄보다 많았습니다. 그렇다면 어떤 전략을 쓸지는 누가, 언제 고를까요?",
        },
      },
      {
        keyword: "레지스트리",
        title: "설정에 적힌 이름으로 전략 고르기",
        scene: "registry",
        body: [
          "lab의 FromConfig는 정책 이름을 생성 함수에 잇는 **레지스트리** 맵에서 이름을 찾아 전략을 만듭니다. 모르는 이름이나 맞지 않는 설정은 시작할 때 오류가 됩니다. GoF는 보통 클라이언트가 구체 전략을 만들어 컨텍스트에 넘긴다고 설명합니다.",
          "gRPC 클라이언트는 서비스 설정의 loadBalancingConfig에 적힌 이름으로 **부하 분산 알고리즘**을 고릅니다. 목록을 순서대로 보다가 지원하는 첫 정책에서 멈추고, 지원하는 정책이 하나도 없으면 설정 전체가 무효입니다. 기록한 실행에서 grpc-go 1.83.2는 이 항목의 설정 예시를 받아들였는데, 이때 least_request_experimental은 등록돼 있지 않았습니다. 그 패키지를 import하자 등록됐고, 등록되지 않은 이름 하나만 적은 설정은 거부됐습니다.",
          "AWS SDK도 retry_mode 설정으로 standard, adaptive, legacy 가운데 재시도 전략을 고릅니다.",
        ],
        note: {
          kind: "limit",
          text: "GoF는 클라이언트가 전략의 차이를 알아야 고를 수 있다는 점을 단점으로 듭니다. 고를 수 있게 된 뒤에도 질문이 남습니다. 인터페이스를 거치는 호출은 switch보다 비쌀까요? 정책이 함수 하나라면 타입이 꼭 필요할까요?",
        },
      },
      {
        keyword: "함수 값 전략",
        title: "함수 하나짜리 전략과 호출 비용 재기",
        scene: "bench",
        body: [
          "Go 표준 라이브러리는 두 모양을 다 씁니다. sort.Sort는 Len, Less, Swap을 가진 sort.Interface를 받고, slices.SortFunc는 비교 함수 하나를 받습니다. sort.Sort 문서는 많은 경우 더 새 함수인 slices.SortFunc가 쓰기 편하고 더 빠르다고 적습니다. TypeScript에서도 이 항목의 예시처럼 (attempt: number) => number 같은 함수 타입이 전략이 됩니다.",
          "lab에서 같은 exponential 계산을 switch, 인터페이스 메서드, 함수 값으로 부르고 go test -bench로 10번씩 쟀습니다. Apple M4 Pro 한 대에서 호출 한 번의 중앙값은 switch 2.73ns, 인터페이스 2.45ns, 함수 값 2.51ns였고, 셋 다 할당이 0이었습니다. 이 기록에서 셋의 차이는 0.3ns 안이었습니다. 한 기계에서 잰 값이라 다른 환경의 결과를 대신하지 않습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Exponential backoff",
        gloss: "Waiting longer by a constant factor after each failed retry.",
        slug: "exponential-backoff",
      },
      {
        term: "Strategy",
        gloss:
          "A behavioral pattern that defines a family of algorithms, encapsulates each one, and makes them interchangeable without changing the code that uses them.",
      },
      {
        term: "Context",
        gloss:
          "The code that calls the algorithm only through the strategy interface. In the lab, the retry loop.",
      },
      {
        term: "Registry",
        gloss: "A table from the name written in the config to the code that builds that strategy.",
      },
      {
        term: "Load balancing algorithm",
        gloss:
          "The rule that picks the server for a request. gRPC treats it as a policy chosen by name.",
        slug: "lb-algorithms",
      },
    ],
    chapters: [
      {
        keyword: "Branching on a condition",
        title: "Switch on the policy name",
        scene: "switch",
        body: [
          "A [retry](retry) waits before it sends a failed call again. How long it waits is set by the policy name in the config. The easiest path is a switch in every function that needs the policy name.",
          "The recorded runs for this entry built a small Go retry lab and counted with go/parser. Delay, which computes the wait, Validate, which checks the config, and Describe, which makes the label for logs and metrics, each switched on the policy name. There were 3 switches and 6 cases for constant and linear.",
        ],
        note: {
          kind: "limit",
          text: "One policy's code is spread over three functions. What happens when a new policy is added?",
        },
      },
      {
        keyword: "Adding a policy",
        title: "One new policy rewrites three functions and their tests",
        scene: "addSwitch",
        body: [
          "**Exponential backoff**, which multiplies the wait after each failure, was added as the exponential policy. In the recorded run 7 existing files changed (4 code, 3 test), adding 24 lines and removing 2. The cases went from 6 to 9.",
          "GoF write that it's difficult to add new algorithms and vary existing ones when the algorithm is an integral part of a client, and that code containing many conditional statements often indicates the need to apply the Strategy pattern.",
        ],
        note: {
          kind: "limit",
          text: "Reviewing the new policy means reading the cases in three functions. What if each policy's code lived in one place, and callers used only a common interface? That is a **strategy**.",
        },
      },
      {
        keyword: "Strategy",
        title: "One type per policy, called through an interface",
        scene: "strategy",
        body: [
          "GoF's **strategy** defines a family of algorithms, encapsulates each one, and makes them interchangeable. The code that uses the algorithm is the **context**, and it calls the algorithm only through the strategy interface. In the lab, the Policy interface has Delay and String, and constant and linear each implement it in their own file. The retry loop, retry.Do, calls only Delay.",
          "Adding the same exponential policy changed 1 existing file, backoff.go (+4 -2, a config field and the registry entry). 2 new files appeared, exponential.go and its test. No existing test file changed, and the test cases went from 7 to 9.",
        ],
        note: {
          kind: "cost",
          text: "There are more types and files, and the change added 56 lines against 24 on the switch side. Who picks the strategy, and when?",
        },
      },
      {
        keyword: "Registry",
        title: "Pick the strategy by the name in the config",
        scene: "registry",
        body: [
          "The lab's FromConfig looks the name up in a **registry** map from policy names to constructors and builds the strategy. An unknown name or a config that doesn't fit fails at startup. GoF describe clients that usually create a ConcreteStrategy and pass it to the context.",
          "A gRPC client picks its **load balancing algorithm** by the name in the service config's loadBalancingConfig. It goes through the list in order and stops at the first policy it supports; if the list has no supported policy, the whole service config is invalid. In the recorded run grpc-go 1.83.2 accepted this entry's config example while least_request_experimental was not registered. Importing that package registered it, and a config naming only an unregistered policy was rejected.",
          "The AWS SDKs likewise pick a retry strategy with the retry_mode setting: standard, adaptive or legacy.",
        ],
        note: {
          kind: "limit",
          text: "GoF list as a drawback that a client must understand how strategies differ before it can select one. Once it can choose, questions remain. Does the call through an interface cost more than a switch? If a policy is one function, does it need a type at all?",
        },
      },
      {
        keyword: "A function as the strategy",
        title: "One-function strategies and what the call costs",
        scene: "bench",
        body: [
          "The Go standard library uses both shapes. sort.Sort takes a sort.Interface with Len, Less and Swap, and slices.SortFunc takes one comparison function. The sort.Sort docs note that in many situations the newer slices.SortFunc is more ergonomic and runs faster. In TypeScript, a function type such as (attempt: number) => number is the strategy, as in this entry's example.",
          "The lab called the same exponential computation through a switch, an interface method and a func value, and measured each 10 times with go test -bench. On one Apple M4 Pro, the median per call was 2.73 ns for the switch, 2.45 ns for the interface and 2.51 ns for the func value, with 0 allocations for all three. In this record the three were within 0.3 ns of each other. It is one machine's measurement and doesn't stand for other environments.",
        ],
      },
    ],
  },
};
