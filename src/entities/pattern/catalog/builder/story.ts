import type { SceneId } from "@/entities/pattern/catalog/builder/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/builder.tsv
// 기록한 실행: research/verify/builder/run.sh (results.tsv, recordedRuns.ts)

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
        term: "빌더",
        gloss:
          "복잡한 객체의 생성 과정을 표현과 분리해, 같은 생성 과정으로 다른 표현을 만들게 하는 생성 패턴입니다.",
      },
      {
        term: "디렉터",
        gloss:
          "빌더 인터페이스로 생성 단계를 차례로 부르는 쪽입니다. GoF 예에서는 RTF 문서를 읽는 리더입니다.",
      },
      {
        term: "함수형 옵션",
        gloss:
          "설정 하나를 바꾸는 함수를 가변 인자로 받는 Go 관용구입니다. 생성자는 기본값에서 시작해 옵션을 차례로 적용합니다.",
      },
      {
        term: "옵션 객체",
        gloss: "선택 속성을 가진 객체 하나로 설정을 받는 TypeScript의 흔한 생성 함수 모양입니다.",
      },
      {
        term: "exactOptionalPropertyTypes",
        gloss:
          "선택 속성에 undefined를 넣는 것을 막는 TypeScript 컴파일러 설정입니다. strict에 포함되지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "생성자 인자",
        title: "설정을 모두 생성자 인자로 받기",
        scene: "positional",
        body: [
          "HTTP 클라이언트에는 기본 URL 말고도 타임아웃, 재시도 횟수, User-Agent, 클라이언트 인증서와 키 같은 설정이 붙습니다. 가장 단순한 방법은 생성자가 모든 설정을 정해진 순서의 인자로 받는 것입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고 go/ast로 셌습니다. 호출부 12곳이 인자 6개씩 72개 값을 썼고, 그중 호출부가 원한 값은 27개였습니다. 나머지 45개는 기본값을 다시 쓴 것입니다.",
        ],
        note: {
          kind: "limit",
          text: "호출부는 원하지 않는 값까지 순서대로 알아야 합니다. 여기에 설정을 하나 더하면 어떻게 될까요?",
        },
      },
      {
        keyword: "인자 추가",
        title: "설정 하나를 더하면 호출부가 모두 깨지는 문제",
        scene: "addParam",
        body: [
          "lab은 라이브러리에만 최대 연결 수(maxConns) 인자를 더하고 호출부는 그대로 두었습니다. go build -gcflags=-e로 오류 개수 제한을 풀고 세자, 호출부 12곳이 모두 not enough arguments 오류로 컴파일되지 않았습니다.",
          "TypeScript lab도 같았습니다. tsc 6.0.3에서 위치 인자 함수를 부르는 호출부 12곳이 모두 TS2554 오류를 냈습니다. 인자 조합마다 생성자를 따로 두는 방법도 있지만, Dave Cheney는 가능한 조합을 모두 제공하면 금세 감당하기 어려워진다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "설정마다 자리가 고정된 것이 문제입니다. 그렇다면 설정을 이름 있는 필드로 묶어 한 번에 넘기면 어떨까요?",
        },
      },
      {
        keyword: "설정 구조체",
        title: "설정을 구조체 하나로 넘기기",
        scene: "config",
        body: [
          "Config 구조체는 필드 이름으로 값을 넘기고, 쓰지 않은 필드는 0 값이 됩니다. 같은 maxConns 추가에서 깨진 호출부는 0곳이었고, 호출부가 쓴 값도 27개로 줄었습니다.",
          "대신 0 값이 설정하지 않음과 0으로 설정함을 구분하지 못합니다. lab의 NewClient는 Retries가 0이면 기본값 3을 넣습니다. 재시도 0회를 원한 payments와 audit 호출부는 기록한 실행에서 둘 다 3회 재시도로 만들어졌습니다. Cheney도 설정 구조체에서는 Port에 0을 넘긴 것과 넘기지 않은 것을 구분할 수 없다고 지적합니다.",
        ],
        note: {
          kind: "limit",
          text: "구조체 하나로는 값과 설정했는지를 함께 담기 어렵습니다. 설정을 하나씩 받으면서, 받은 값은 0이라도 그대로 쓰는 방법은 없을까요?",
        },
      },
      {
        keyword: "빌더",
        title: "단계별로 받고 Build에서 한 번 검사하기",
        scene: "builder",
        body: [
          "GoF는 **빌더**의 의도를 복잡한 객체의 생성 과정을 표현과 분리해, 같은 생성 과정으로 다른 표현을 만들게 하는 것이라고 씁니다. 원래 예에서는 RTF 문서를 읽는 리더가 **디렉터**로서 빌더 인터페이스의 단계를 부르고, ASCII 같은 형식마다 다른 변환기가 결과를 만듭니다. 클라이언트는 완성된 제품을 빌더에서 꺼냅니다.",
          "설정이 많은 객체에서는 같은 생각을 메서드 체인으로 씁니다. lab의 빌더는 기본값에서 시작하고, Retries(0)처럼 부른 값은 0이라도 그대로 씁니다. 재시도 0회를 원한 두 호출부는 0회로 만들어졌고, MaxConns 메서드를 더해도 깨진 호출부는 0곳이었습니다.",
          "인증서와 키처럼 함께 있어야 하는 조합은 모든 단계가 끝난 Build에서 한 번 검사합니다. lab은 네 방식 모두 만드는 자리에서 이 규칙을 검사했고, 키 없이 인증서만 준 경우 모두 오류를 돌려주고 클라이언트를 만들지 않았습니다. 코드 예시의 Build는 빌더의 값을 복사해 돌려주므로, 그 뒤에 빌더를 바꿔도 만든 클라이언트는 그대로입니다.",
        ],
        note: {
          kind: "cost",
          text: "라이브러리 코드는 32줄에서 46줄로 늘었습니다. 설정마다 메서드가 하나씩 생기기 때문입니다. Go에는 빌더 타입 없이 같은 일을 하는 관용구가 있는데, 그 비용은 얼마일까요?",
        },
      },
      {
        keyword: "함수형 옵션",
        title: "옵션 함수로 설정을 넘기고 생성 비용 재기",
        scene: "bench",
        body: [
          "Rob Pike는 2014년 1월 글에서 옵션을 타입의 상태 하나를 바꾸는 함수(type option func(*Foo))로 표현했습니다. Dave Cheney는 이 방식을 **함수형 옵션**으로 소개하며, 기본값이 합리적이고 설정을 계속 늘릴 수 있으며 nil이나 빈 값을 넘길 필요가 없다고 정리합니다. gRPC-Go의 NewClient(target string, opts ...DialOption)가 이 모양입니다.",
          "기록한 실행은 설정 3개로 클라이언트 하나를 만드는 비용을 go test -bench로 6번씩 쟀습니다(-cpu 1, 중앙값). 생성자 인자 18.05 ns, 설정 구조체 23.69 ns, 빌더 23.54 ns, 함수형 옵션 25.97 ns였고, 할당은 모두 1회 80 B였습니다. go test -gcflags=-m은 옵션 클로저 3개가 힙으로 빠져나가지 않는다고 보고했습니다. Apple M4 Pro 한 대의 로컬 실행이므로 숫자는 환경마다 다릅니다.",
        ],
        note: {
          kind: "limit",
          text: "Go에서 방식 사이의 차이는 클라이언트 하나에 수 나노초였습니다. TypeScript에서는 객체 리터럴이 이 자리를 맡는데, 옵션 객체에도 0 값과 같은 함정이 있을까요?",
        },
      },
      {
        keyword: "옵션 객체",
        title: "TypeScript 옵션 객체에서 undefined 막기",
        scene: "tsOptions",
        body: [
          "TypeScript에서는 선택 속성을 가진 **옵션 객체** 하나를 받는 함수가 흔한 모양입니다. TypeScript lab에서 maxConns를 더하자 위치 인자 함수 호출부는 12곳 모두 오류였고, 옵션 객체 호출부는 tsc 오류가 0개였습니다.",
          "함정은 undefined입니다. 값이 없을 수도 있는 변수를 retries에 그대로 넘기자, lab의 createClient는 기본값 객체 위에 옵션을 펼치면서(...options) 기본값 3을 undefined로 덮었습니다. 타입은 number였지만 node로 실행한 결과는 undefined였습니다.",
          "TypeScript 문서는 **exactOptionalPropertyTypes**를 켜면 선택 속성에 undefined를 넣을 수 없다고 설명하고, 이 설정은 strict에 포함되지 않습니다. 이 항목의 설정 예시로 켜자 같은 호출이 TS2379 오류로 컴파일에서 멈췄습니다. 코드 예시의 createClient는 키마다 ??로 기본값을 채워 이 설정 없이도 undefined를 기본값으로 처리합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Builder",
        gloss:
          "A creational pattern that separates the construction of a complex object from its representation, so the same construction process can create different representations.",
      },
      {
        term: "Director",
        gloss:
          "The part that calls the construction steps through the builder interface. In the GoF example, the reader that parses an RTF document.",
      },
      {
        term: "Functional options",
        gloss:
          "A Go idiom that takes each setting as a function in a variadic argument. The constructor starts from the defaults and applies the options in order.",
      },
      {
        term: "Options object",
        gloss:
          "A common TypeScript constructor shape that takes the settings as one object with optional properties.",
      },
      {
        term: "exactOptionalPropertyTypes",
        gloss:
          "A TypeScript compiler setting that stops undefined from being put in an optional property. It is not part of strict.",
      },
    ],
    chapters: [
      {
        keyword: "Constructor arguments",
        title: "Take every setting as a constructor argument",
        scene: "positional",
        body: [
          "An HTTP client takes more than a base URL: a timeout, a retry count, a User-Agent, a client certificate and its key. The simplest way is a constructor that takes every setting as an argument, in a fixed order.",
          "The recorded runs for this entry built a small Go lab and counted with go/ast. The 12 call sites wrote 6 arguments each, 72 values, of which the call sites wanted 27. The other 45 wrote a default again.",
        ],
        note: {
          kind: "limit",
          text: "Each call site has to know every value in order, even the ones it doesn't want. What happens when one more setting is added?",
        },
      },
      {
        keyword: "Adding an argument",
        title: "One more setting breaks every call site",
        scene: "addParam",
        body: [
          "The lab added a max connections argument (maxConns) to the library only and left the call sites alone. Counting with go build -gcflags=-e, which lifts the limit on reported errors, all 12 call sites failed to compile with not enough arguments.",
          "The TypeScript lab did the same: with tsc 6.0.3 all 12 call sites of the positional function failed with TS2554. A separate constructor per combination of arguments is another way, but Dave Cheney writes that providing every possible permutation can quickly become overwhelming.",
        ],
        note: {
          kind: "limit",
          text: "The trouble is that every setting has a fixed position. So what if the settings were named fields passed together?",
        },
      },
      {
        keyword: "Config struct",
        title: "Pass the settings as one struct",
        scene: "config",
        body: [
          "A Config struct passes values by field name, and fields left out are zero values. The same maxConns addition broke 0 call sites, and the call sites wrote 27 values.",
          'In exchange, a zero value can\'t tell "not set" from "set to 0". The lab\'s NewClient puts the default 3 into Retries when it is 0. In the recorded run, the payments and audit call sites, which asked for 0 retries, were both built with 3. Cheney points out the same thing: with a config struct, passing 0 as the Port can\'t be told apart from leaving it out.',
        ],
        note: {
          kind: "limit",
          text: "One struct can't easily hold both a value and whether it was set. Is there a way to take the settings one by one and keep each value given, 0 included?",
        },
      },
      {
        keyword: "Builder",
        title: "Take the steps one by one and check once in Build",
        scene: "builder",
        body: [
          "GoF give the intent of the **builder** as separating the construction of a complex object from its representation, so that the same construction process can create different representations. In their example an RTF reader acts as the **director**, calling the steps of the builder interface, and a different converter per format, such as ASCII, produces the result. The client retrieves the finished product from the builder.",
          "Objects with many settings use the same idea as a chain of method calls. The lab's builder starts from the defaults and keeps any value called, 0 included, as in Retries(0). The two call sites that wanted 0 retries got 0, and adding a MaxConns method broke 0 call sites.",
          "A combination that has to come together, like a certificate and its key, is checked once in Build, after every step. The lab checks this rule where the client is built in all four styles, and in each one a certificate without its key returned an error and no client. The code example's Build returns a copy of the builder's values, so changing the builder afterwards leaves the built client as it was.",
        ],
        note: {
          kind: "cost",
          text: "The library grew from 32 to 46 lines, one method per setting. Go has an idiom that does the same without a builder type. What does it cost?",
        },
      },
      {
        keyword: "Functional options",
        title: "Pass settings as option functions and measure the cost",
        scene: "bench",
        body: [
          "In a January 2014 post Rob Pike wrote options as functions that set one piece of a type's state (type option func(*Foo)). Dave Cheney presented this as **functional options**, summing it up as sensible defaults, highly configurable, able to grow over time, and never requiring nil or an empty value. gRPC-Go's NewClient(target string, opts ...DialOption) has this shape.",
          "The recorded run used go test -bench to build one client with 3 settings each way, 6 runs each (-cpu 1, median). Constructor arguments took 18.05 ns, the config struct 23.69 ns, the builder 23.54 ns and functional options 25.97 ns, each with 1 allocation of 80 B. go test -gcflags=-m reported that the 3 option closures do not escape to the heap. These are local runs on one Apple M4 Pro, so the numbers differ by machine.",
        ],
        note: {
          kind: "limit",
          text: "In Go the styles differed by a few nanoseconds per client. In TypeScript an object literal takes this place. Does an options object have a trap like the zero value?",
        },
      },
      {
        keyword: "Options object",
        title: "Keep undefined out of a TypeScript options object",
        scene: "tsOptions",
        body: [
          "In TypeScript a function that takes one **options object** with optional properties is the common shape. When the TypeScript lab added maxConns, all 12 call sites of the positional function failed, and the options object's call sites had 0 tsc errors.",
          "The trap is undefined. When a variable that may be undefined was passed straight into retries, the lab's createClient spread the options over its defaults (...options) and overwrote the default 3 with undefined. The type said number, but running it with node gave undefined.",
          "The TypeScript docs explain that with **exactOptionalPropertyTypes** on, undefined can't be put in an optional property, and the setting is not part of strict. Turned on with this entry's config example, the same call stopped at compile time with TS2379. The code example's createClient fills each key's default with ??, so it treats undefined as the default even without the setting.",
        ],
      },
    ],
  },
};
