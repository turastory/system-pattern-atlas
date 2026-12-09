import type { SceneId } from "@/entities/pattern/catalog/hyrums-law/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/hyrums-law.tsv
// 기록한 실행: research/verify/hyrums-law/run.sh (results.tsv, recordedRuns.ts). lab은 만든 예이고,
// 사용자 집단은 시드로 정한 모델입니다.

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
        term: "하이럼의 법칙",
        gloss:
          "API 사용자가 충분히 많으면 계약에 무엇을 약속했든 시스템의 관찰 가능한 모든 동작에 누군가 의존한다는 관찰입니다.",
      },
      {
        term: "암묵적 인터페이스",
        gloss:
          "문서화한 인터페이스가 아니라 사용자가 실제로 기대게 된 구현의 동작 전체입니다. 사용자가 많아질수록 구현과 같아집니다.",
      },
      {
        term: "버그 호환성",
        gloss: "구현을 바꿀 때 버그까지 그대로 지켜야 하는 상황을 가리키는 말입니다.",
      },
      {
        term: "맵 순회 순서",
        gloss:
          "Go 1부터 for range로 맵을 돌 때의 순서는 예측할 수 없다고 정의되어, 같은 루프를 다시 돌아도 달라질 수 있습니다.",
      },
      {
        term: "GODEBUG",
        gloss:
          "Go 프로그램의 특정 동작을 정하는 key=value 설정입니다. 호환성을 깨는 변경마다 옛 동작으로 돌아갈 설정을 둡니다.",
      },
    ],
    chapters: [
      {
        keyword: "하이럼의 법칙",
        title: "약속하지 않은 동작에도 사용자가 기대기",
        scene: "contract",
        body: [
          "Hyrum Wright는 Google 엔지니어 시절 아주 복잡한 소프트웨어 시스템에서 저수준 인프라 이전 작업을 하며 본 것을 이렇게 정리했습니다. API 사용자가 충분히 많으면 계약에 무엇을 약속했든 시스템의 관찰 가능한 모든 동작에 누군가 의존합니다. 그는 이름을 붙인 사람은 Titus Winters라고 적었고, 이 말이 **하이럼의 법칙**으로 퍼졌습니다.",
          "이 항목의 lab은 설명을 위해 만든 예입니다. 재고 라이브러리의 문서는 오류가 ErrNotFound를 감싼다는 것, 검색 결과가 가격 오름차순이라는 것, JSON에 id, name, price 키가 있다는 것까지만 약속합니다. 소비자 10개는 같은 일을 두 방식으로 합니다. 다섯은 오류 메시지 문구, 같은 가격끼리의 순서, JSON 바이트, 첫 번째 태그, 빈 결과가 []라는 점을 읽고, 다섯은 계약에 적힌 것만 읽습니다. 이 시뮬레이션에서 1.4.0은 소비자 10개를 모두 만족시켰습니다.",
        ],
        note: {
          kind: "limit",
          text: "다음 릴리스 1.4.1은 구현 세부 다섯 곳을 바꾸지만 계약은 하나도 어기지 않습니다. 소비자에게는 무슨 일이 생길까요?",
        },
      },
      {
        keyword: "암묵적 인터페이스",
        title: "계약을 지킨 변경이 사용자를 깨뜨리기",
        scene: "release",
        body: [
          "Hyrum은 인터페이스가 이론상 소비자와 구현자를 나누지만, 사용이 늘면 소비자가 인터페이스로 [드러난 구현 세부](leaky-abstractions)에 기대게 된다고 씁니다. 그 결과 구현은 문서화한 인터페이스와 사용으로 굳어진 **암묵적 인터페이스**를 모두 지켜야 하고, 이를 흔히 **버그 호환성**(bug-for-bug compatibility)이라고 부른다고 적습니다.",
          "이 시뮬레이션에서 [계약 테스트](contract-testing)는 1.4.0과 1.4.1에서 모두 통과했습니다. 변경을 하나씩 적용하자 각 변경이 약속 밖을 읽던 소비자를 정확히 하나씩 깨뜨렸고, 다섯을 모두 담은 1.4.1에서는 소비자 10개 중 5개가 깨졌습니다. 태그를 맵에 담은 변경은 새 저장소 1000개 중 243개에서만 primary-tag를 깨뜨렸습니다. 이 수는 Go 맵 순회 순서에 따라 실행마다 달라집니다. Software Engineering at Google은 구현 세부만 바꾼다는 [유의적 버전](semantic-versioning)의 패치 버전을 안전하다고 보는 생각이 하이럼의 법칙과 정면으로 부딪힌다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "여기서는 소비자를 직접 만들었습니다. 실제 사용자가 늘어나면 기대는 동작은 얼마나 늘어날까요?",
        },
      },
      {
        keyword: "사용자 수",
        title: "사용자가 늘수록 모든 동작에 누군가 기대기",
        scene: "population",
        body: [
          "Hyrum은 모든 소비자가 같은 암묵적 인터페이스에 기대지는 않지만, 소비자가 충분히 많으면 암묵적 인터페이스가 결국 구현과 정확히 같아진다고 씁니다. 그때 인터페이스는 사라지고 구현이 인터페이스가 됩니다.",
          "이 시뮬레이션은 문서에 없는 동작 40개를 두고, 사용자마다 각 동작에 1/10에서 1/10,000 사이의 확률로 기대게 한 모델입니다. 누군가 기대는 동작 수의 예측은 동작마다 1 - (1 - p)^N을 더한 값입니다. 이 시뮬레이션에서 사용자 100명이면 14개(예측 16.74), 1000명이면 26개(29.26), 1만 명이면 39개(38.57), 10만 명이면 40개 모두였습니다. 확률 1/1000인 동작 하나에 기대는 사용자는 1만 명에서 9명, 10만 명에서 108명이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "의존을 아예 막을 수는 없을까요? Go는 약속하지 않은 순서를 일부러 예측할 수 없게 만들었습니다.",
        },
      },
      {
        keyword: "맵 순회 순서",
        title: "순서를 일부러 흔들어 의존을 일찍 드러내기",
        scene: "random",
        body: [
          "Go 1 이전에는 **맵 순회 순서**가 정의되지 않았고 하드웨어마다 달라, 한 기계에서는 늘 통과하던 테스트가 다른 기계에서 깨질 수 있었습니다. Go 1은 그 순서를 같은 루프를 다시 돌아도 예측할 수 없다고 정의했습니다. 순서에 기대는 코드가 문제가 되기 오래전에 일찍 깨지고 고쳐지게 하려는 변경이었습니다.",
          "기록한 실행에서 키 3개짜리 같은 맵을 1000번 돌자 첫 키는 kitchen이 723번, gift가 154번, ceramic이 123번이었습니다. 고르게 섞이지는 않았지만 고정되지도 않았습니다. 새 저장소마다 태그를 맵에 담은 실행에서는 첫 태그를 쓰던 primary-tag가 1000번 중 243번 깨졌습니다. 두 수 모두 Go 맵 순회 순서에 따라 실행마다 달라집니다. Software Engineering at Google은 이렇게 무작위로 만들어도 하이럼의 법칙의 놀라움은 남는다고 씁니다. 해시 순회 순서를 비효율적인 난수 생성기로 쓰는 코드가 있어서, 이제 그 무작위성을 없애면 그 사용자가 깨집니다.",
        ],
        note: {
          kind: "limit",
          text: "버그를 고치는 일처럼 관찰 가능한 동작을 바꿔야만 할 때는 어떻게 할까요?",
        },
      },
      {
        keyword: "GODEBUG",
        title: "깨뜨린 동작을 설정으로 되돌릴 길 두기",
        scene: "godebug",
        body: [
          "Go 문서는 코드가 버그 있는 동작에 기대면 그 버그를 고치는 일이 그 코드를 깨뜨린다고 씁니다. HTTP 클라이언트에서 HTTP/2를 켠 일도 HTTP/2 구현이 잘못된 서버에 연결하던 프로그램을 깨뜨렸습니다. Go는 호환성 규칙이 허용하지만 일부 프로그램을 깨뜨릴 수 있는 변경마다 옛 동작으로 돌아가는 **GODEBUG** 설정을 정의하고, 호환용 설정은 적어도 2년(Go 릴리스 4번) 유지합니다.",
          "Go 1.21은 panic(nil)을 런타임 오류로 바꾸고 panicnil 설정으로 옛 동작을 남겼습니다. 이 항목의 설정 예시는 go.mod의 godebug 블록입니다. 기록한 실행에서 godebug가 없는 모듈은 panic(nil) 뒤 recover()가 *runtime.PanicNilError를 돌려줬고, panicnil=1을 둔 모듈은 nil을 돌려줬습니다. go list는 그 모듈의 기본값을 panicnil=1로 보고했고, 철자가 틀린 설정은 go.mod 오류로 거부했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Hyrum's Law",
        gloss:
          "With a sufficient number of users of an API, it does not matter what you promise in the contract: all observable behaviors of your system will be depended on by somebody.",
      },
      {
        term: "Implicit interface",
        gloss:
          "The implementation behavior consumers have come to rely on, as opposed to the documented interface. Given enough consumers, it matches the implementation.",
      },
      {
        term: "Bug-for-bug compatibility",
        gloss: "Having to keep even the bugs when changing an implementation.",
      },
      {
        term: "Map iteration order",
        gloss:
          "Since Go 1, the order of a for range loop over a map is defined to be unpredictable, even if the same loop runs again.",
      },
      {
        term: "GODEBUG",
        gloss:
          "key=value settings that control parts of a Go program's behavior. Changes that may break programs get a setting to opt back into the old behavior.",
      },
    ],
    chapters: [
      {
        keyword: "Hyrum's Law",
        title: "Users rely on behavior nobody promised",
        scene: "contract",
        body: [
          "Hyrum Wright, then a software engineer at Google, summed up what he saw doing low-level infrastructure migrations in one of the most complex software systems on the planet: with a sufficient number of users of an API, it does not matter what you promise in the contract, all observable behaviors of your system will be depended on by somebody. He credits Titus Winters with naming it, and it spread as **Hyrum's Law**.",
          "This entry's lab is a constructed example. An inventory library documents only that errors wrap ErrNotFound, that search results are sorted by ascending price, and that its JSON has the keys id, name and price. Ten consumers do the same five jobs in two ways. Five read the error message text, the order of equal prices, the JSON bytes, the first tag, and the fact that no results encode as []; five read only what the contract says. In this simulation, release 1.4.0 served all ten.",
        ],
        note: {
          kind: "limit",
          text: "The next release, 1.4.1, changes five implementation details and breaks no part of the contract. What happens to the consumers?",
        },
      },
      {
        keyword: "Implicit interface",
        title: "A change that keeps the contract breaks users",
        scene: "release",
        body: [
          "Hyrum writes that an interface should in theory separate consumers from implementers, but as use grows, consumers rely on [implementation details exposed](leaky-abstractions) through the interface. Changes must then conform to both the documented interface and the **implicit interface** captured by usage, which he says is often referred to as **bug-for-bug compatibility**.",
          "In this simulation the [contract test](contract-testing) passed on both 1.4.0 and 1.4.1. Applied one at a time, each change broke exactly one consumer, the one that read past the contract, and 1.4.1 with all five broke 5 of the 10 consumers. The change that kept tags in a map broke primary-tag on only 243 of 1000 fresh stores. That count depends on Go's map iteration order and changes from run to run. Software Engineering at Google writes that treating [semantic versioning](semantic-versioning) patch releases, which in theory change only implementation details, as safe runs afoul of Hyrum's Law.",
        ],
        note: {
          kind: "limit",
          text: "Here we wrote the consumers ourselves. As real users grow in number, how many behaviors do they come to rely on?",
        },
      },
      {
        keyword: "Number of users",
        title: "More users, and every behavior has someone relying on it",
        scene: "population",
        body: [
          "Hyrum writes that not all consumers depend on the same implicit interface, but given enough consumers, the implicit interface will eventually exactly match the implementation. At that point the interface has evaporated and the implementation has become the interface.",
          "This simulation is a model with 40 undocumented behaviors, where each user relies on each behavior with a probability between 1/10 and 1/10,000. The predicted number of behaviors someone relies on is the sum of 1 - (1 - p)^N over behaviors. In this simulation, 100 users relied on 14 (predicted 16.74), 1000 users on 26 (29.26), 10,000 users on 39 (38.57), and 100,000 users on all 40. The behavior with probability 1/1000 had 9 users relying on it at 10,000 users and 108 at 100,000.",
        ],
        note: {
          kind: "limit",
          text: "Can the dependence be prevented outright? Go made an unpromised order unpredictable on purpose.",
        },
      },
      {
        keyword: "Map iteration order",
        title: "Shake an order on purpose so reliance shows up early",
        scene: "random",
        body: [
          "Before Go 1, **map iteration order** was not defined and in practice differed across hardware platforms, so a test might always pass on one machine but break on another. Go 1 defined the order as unpredictable, even if the same loop is run multiple times with the same map. The change means that code that depends on iteration order is very likely to break early and be fixed long before it becomes a problem.",
          "In the recorded run, 1000 loops over the same 3-key map started with kitchen 723 times, gift 154 times and ceramic 123 times. The order was not uniform, but it was not fixed either. In the run that kept tags in a map for each fresh store, primary-tag, which used the first tag, broke 243 times in 1000. Both counts depend on Go's map iteration order and change from run to run. Software Engineering at Google writes that randomization still allows some Hyrum's Law surprises: there is code that uses hash iteration ordering as an inefficient random-number generator, and removing that randomness now would break those users.",
        ],
        note: {
          kind: "limit",
          text: "And when an observable behavior has to change, as when a bug is fixed?",
        },
      },
      {
        keyword: "GODEBUG",
        title: "Keep a way back to the behavior a change broke",
        scene: "godebug",
        body: [
          "The Go documentation says that if code depends on buggy behavior, fixing the bug will break that code; enabling HTTP/2 in the HTTP client broke programs connecting to servers with buggy HTTP/2 implementations. For a change permitted by the Go 1 compatibility rules that may still break programs, Go defines a **GODEBUG** setting that lets a program opt back into the old behavior, and keeps compatibility settings for at least two years (four Go releases).",
          "Go 1.21 made panic(nil) a run-time error and kept the old behavior behind the panicnil setting. This entry's config example is a godebug block in go.mod. In the recorded run, recover() after panic(nil) returned *runtime.PanicNilError in the module without the block and nil in the module with panicnil=1. go list reported panicnil=1 as that module's default, and a misspelt setting was rejected as a go.mod error.",
        ],
      },
    ],
  },
};
