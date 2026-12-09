import type { SceneId } from "@/entities/pattern/catalog/yagni/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/yagni.tsv
// 기록한 실행: research/verify/yagni/run.sh (results.tsv, recordedRuns.ts). lab은 만든 예입니다.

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
        term: "추정 기능",
        gloss: "아직 쓸 수 있게 내놓지 않은 기능을 받치려고 미리 넣은 코드입니다.",
      },
      {
        term: "YAGNI",
        gloss:
          "You Aren't Gonna Need It. 앞으로 필요하리라 짐작한 능력을 지금 만들지 말라는 익스트림 프로그래밍의 말입니다.",
      },
      {
        term: "만드는 비용",
        gloss: "결국 쓰이지 않은 기능을 분석하고 구현하고 테스트하는 데 든 노력입니다.",
      },
      {
        term: "유지 비용",
        gloss:
          "추정 기능의 코드가 더한 복잡도 때문에 다른 기능을 고치고 디버깅하는 데 더 드는 비용입니다.",
      },
      {
        term: "지연 비용",
        gloss: "추정 기능에 노력을 쓰느라 다른 기능을 늦게 내놓아 잃는 가치입니다.",
      },
      {
        term: "추측성 일반화",
        gloss:
          "쓰일지 모를 미래 기능에 대비해 둔, 쓰지 않는 클래스, 메서드, 필드, 매개변수를 가리키는 코드 냄새입니다.",
      },
    ],
    chapters: [
      {
        keyword: "추정 기능",
        title: "쓸지 모를 확장 지점을 미리 만들기",
        scene: "build",
        body: [
          "이 항목의 lab은 설명을 위해 만든 예입니다. 재무팀은 월별 주문을 CSV로 받습니다. 팀은 곧 JSON, XML, Excel도 필요하리라 보고, 형식마다 구현을 꽂는 Exporter 인터페이스, 형식 레지스트리, 구분자와 헤더와 로캘을 담는 옵션, 고를 수 있는 열 목록을 먼저 만듭니다. 형식은 CSV 하나뿐입니다. Martin Fowler는 아직 쓸 수 있게 내놓지 않은 기능을 받치는 코드를 **추정 기능**(presumptive feature)이라고 부릅니다.",
          "이 항목의 기록은 같은 내보내기를 함수 하나로 만든 simple과 이 구조를 둔 plugin을 go/ast로 셌습니다. plugin은 코드 140줄, 테스트 111줄, 테스트 12개, 공개 이름 23개였고, simple은 코드 46줄, 테스트 31줄, 테스트 2개, 공개 이름 6개였습니다. 형식마다 구현을 바꿔 끼우는 Exporter는 [전략](strategy) 모양이고, 구현은 CSV 하나였습니다.",
        ],
        note: {
          kind: "cost",
          text: "plugin이 더 든 코드 94줄과 테스트 80줄은 아직 아무 형식도 더하지 않습니다. 필요해질 때 만들면 어떨까요? 이것이 **YAGNI**입니다.",
        },
      },
      {
        keyword: "YAGNI",
        title: "필요해질 때 만들기",
        scene: "odds",
        body: [
          "**YAGNI**는 You Aren't Gonna Need It의 줄임말로, 앞으로 필요하리라 짐작한 능력을 지금 만들지 말라는 익스트림 프로그래밍의 말입니다. Fowler는 이 말이 C3 프로젝트에서 Chet Hendrickson이 곧 필요할 기능을 가져올 때마다 Kent Beck이 필요 없을 거라고 답한 대화에서 나왔다고 적습니다. Ron Jeffries는 1998년 글에서 필요하리라 예견할 때가 아니라 실제로 필요할 때 구현하라고 씁니다.",
          "Fowler의 첫 논거는 지금 필요하다고 생각하는 추정 기능이 틀릴 가능성이 높다는 것입니다. Kohavi 등은 Microsoft에서 지표 개선을 노린 아이디어 가운데 약 1/3만 그 지표를 개선했다고 보고하고, Fowler는 이를 근거로 필요 없는 기능을 만들 확률을 적어도 2/3로 봅니다. 기능이 쓸모없어지면 분석, 구현, 테스트에 든 노력이 **만드는 비용**(cost of build)으로 남습니다.",
        ],
        note: {
          kind: "limit",
          text: "그래도 요구가 바뀌면 단순하게 만든 쪽이 더 많이 고쳐야 하지 않을까요?",
        },
      },
      {
        keyword: "유지 비용",
        title: "실제로 온 변경은 다른 방향",
        scene: "stream",
        body: [
          "다음에 온 요구는 새 형식이 아니었습니다. 한 달 주문이 메모리에 다 들어가지 않게 되어, 저장소가 주는 순서대로 한 줄씩 써야 했습니다. 기록한 실행에서 simple은 파일 5개를 고쳐 29줄이 늘고 11줄이 줄었고, plugin은 파일 6개를 고쳐 30줄이 늘고 12줄이 줄었습니다. plugin은 모든 형식이 구현해야 하는 Exporter 인터페이스의 시그니처를 바꿨습니다.",
          "고친 코드 파일의 기존 줄은 simple이 46줄, plugin이 107줄이었습니다. Fowler는 추정 기능의 코드가 소프트웨어를 복잡하게 만들어 수정과 디버깅을 어렵게 하고 다른 기능의 비용을 늘린다고 보고, 이를 **유지 비용**(cost of carry)이라고 부릅니다. 미래의 유연성을 위한 추상화에도 같은 논리를 적용합니다. 그 기능이 필요 없을 수 있고, 필요하더라도 지금 떠올린 추상화는 실제로 필요할 때 배운 것과 맞지 않으리라고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "예상한 기능이 정말 온다면 미리 만든 쪽이 이기지 않을까요?",
        },
      },
      {
        keyword: "지연 비용",
        title: "예상한 JSON 형식이 실제로 올 때",
        scene: "json",
        body: [
          "같은 lab에 예상했던 JSON 형식을 더해 봤습니다. plugin은 새 파일 2개와 등록된 형식 목록을 확인하던 테스트 1개를 고쳐 44줄이 늘고 1줄이 줄었습니다. simple은 새 파일 2개에 호출하는 쪽의 switch와 그 테스트까지 파일 5개를 고쳐 59줄이 늘고 5줄이 줄었습니다. 이 변경만 보면 plugin이 덜 고쳤습니다.",
          "JSON을 더한 뒤 코드는 simple이 71줄, plugin이 160줄이었습니다. plugin의 JSON 구현은 Options의 네 필드 가운데 Fields만 썼고, Locale은 어느 형식도 읽지 않았습니다. Fowler는 추정 기능을 지금 만들지 나중에 만들지 비교할 때, 그 노력으로 다른 기능을 먼저 내놓지 못한 **지연 비용**(cost of delay)까지 따져야 한다고 씁니다. 기능이 필요할 때 할 리팩터링을 상상해 보면 나중에 더하는 비용이 크게 늘지 않는다고 납득하는 경우가 많다고도 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "YAGNI는 나중에 바꾸기 쉬운 코드를 전제로 합니다. 그 전제는 무엇이 지키고, 이미 들어온 추정 코드는 어떻게 찾을까요?",
        },
      },
      {
        keyword: "추측성 일반화",
        title: "YAGNI가 기대는 조건과 도구가 찾는 것",
        scene: "deadcode",
        body: [
          "Fowler는 YAGNI가 추정 기능을 받치는 능력에만 해당하고, 소프트웨어를 고치기 쉽게 만드는 노력에는 해당하지 않는다고 씁니다. 리팩터링은 코드를 바꾸기 쉽게 하므로 YAGNI 위반이 아니고, 자체 테스트 코드와 [지속적 전달](continuous-delivery)은 진화적 설계를 가능하게 하는 실천이며, 이것이 없으면 YAGNI는 이로운 실천에서 저주로 바뀐다고 적습니다.",
          "Refactoring.Guru는 쓰지 않는 클래스, 메서드, 필드, 매개변수를 **추측성 일반화**(Speculative Generality)라는 코드 냄새로 분류하고, 프레임워크를 만들 때는 프레임워크 자신이 쓰지 않는 기능을 두는 것이 타당하다고 예외를 둡니다.",
          "이 항목의 설정 예시는 main에서 닿지 않는 함수를 보고하는 deadcode를 GitHub Actions에서 돌립니다. 기록한 실행에서 deadcode는 simple에서 0개, plugin에서 테스트만 부르는 Formats와 FieldsByName 2개를 보고했습니다. main이 거쳐 가는 Register, Lookup과 main이 부르지 않는 인터페이스 메서드 ContentType은 보고하지 않았고, Exporter와 Options 같은 타입은 검사 대상이 아닙니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Presumptive feature",
        gloss: "Code that supports a feature that isn't yet being made available for use.",
      },
      {
        term: "YAGNI",
        gloss:
          "You Aren't Gonna Need It: an Extreme Programming mantra that a capability presumed to be needed in the future should not be built now.",
      },
      {
        term: "Cost of build",
        gloss:
          "The effort spent on analyzing, programming and testing a feature that turns out not to be used.",
      },
      {
        term: "Cost of carry",
        gloss:
          "The extra cost of modifying and debugging other features because of the complexity a presumptive feature adds.",
      },
      {
        term: "Cost of delay",
        gloss:
          "The value lost because effort went into a presumptive feature instead of releasing another feature earlier.",
      },
      {
        term: "Speculative Generality",
        gloss:
          "A code smell: an unused class, method, field or parameter created just in case, for anticipated future features.",
      },
    ],
    chapters: [
      {
        keyword: "Presumptive feature",
        title: "Build extension points that may never be used",
        scene: "build",
        body: [
          "This entry's lab is a constructed example. The finance team gets the monthly orders as CSV. The team expects JSON, XML and Excel to follow soon, so it first builds an Exporter interface that each format plugs into, a format registry, options for the delimiter, header and locale, and a list of selectable columns. CSV is the only format. Martin Fowler calls code that supports a feature that isn't yet being made available for use a **presumptive feature**.",
          "The recorded runs for this entry counted with go/ast a simple state that writes the export with one function and a plugin state with this structure. The plugin state had 140 code lines, 111 test lines, 12 tests and 23 exported names; the simple one had 46 code lines, 31 test lines, 2 tests and 6 exported names. The Exporter, which swaps one implementation per format, has the shape of a [strategy](strategy), and CSV was its only implementation.",
        ],
        note: {
          kind: "cost",
          text: "The 94 extra code lines and 80 extra test lines in the plugin state don't add any format yet. What if they were built when needed? That is **YAGNI**.",
        },
      },
      {
        keyword: "YAGNI",
        title: "Build it when it is needed",
        scene: "odds",
        body: [
          "**YAGNI** stands for You Aren't Gonna Need It, an Extreme Programming mantra that a capability we presume our software needs in the future should not be built now. Fowler writes that the phrase comes from an early conversation on the C3 project, where Chet Hendrickson brought Kent Beck a series of capabilities the system would soon need, and to each one Kent replied that you aren't going to need it. Ron Jeffries wrote in 1998: always implement things when you actually need them, never when you just foresee that you need them.",
          "Fowler's first argument is that while we may now think we need a presumptive feature, it's likely that we will be wrong. Kohavi et al. report that at Microsoft only about 1/3 of ideas improved the metrics they were designed to improve, and Fowler takes this to put the odds of building an unnecessary feature at at least 2/3. When the feature turns out useless, the effort spent on analyzing, programming and testing it remains as the **cost of build**.",
        ],
        note: {
          kind: "limit",
          text: "Still, when requirements change, doesn't the simple version need more rework?",
        },
      },
      {
        keyword: "Cost of carry",
        title: "The change that came went another way",
        scene: "stream",
        body: [
          "The next request was not a new format. A month's orders no longer fit in memory, so rows had to be written one at a time in the order the store hands them out. In the recorded run, the simple state changed 5 files, adding 29 lines and removing 11; the plugin state changed 6 files, adding 30 and removing 12. The plugin state changed the signature of the Exporter interface, which every format has to implement.",
          "The code files that changed held 46 lines before the change in the simple state and 107 in the plugin state. Fowler writes that the code for a presumptive feature adds complexity that makes the software harder to modify and debug, increasing the cost of other features, and calls this the **cost of carry**. He applies the same argument to abstractions for future flexibility: you may not need the other functions, or if you do, your current ideas of what abstractions you'll need will not match what you learn when you actually need them.",
        ],
        note: {
          kind: "limit",
          text: "And when the presumed feature does arrive, doesn't the version that built it early win?",
        },
      },
      {
        keyword: "Cost of delay",
        title: "The presumed JSON format arrives",
        scene: "json",
        body: [
          "The lab then added the presumed JSON format. The plugin state added 2 new files and changed 1 test that checked the list of registered formats, adding 44 lines and removing 1. The simple state added 2 new files and changed the caller's switch and its test, 5 files in all, adding 59 lines and removing 5. For this change alone, the plugin state changed less.",
          "After JSON, the simple state had 71 code lines and the plugin state 160. The plugin's JSON implementation used only Fields of the four Options fields, and no format read Locale. Fowler writes that comparing building now with building later has to account for the **cost of delay**: the other feature the effort could have released earlier. He also writes that imagining the refactoring needed to add the capability later is often enough to show it won't be significantly more expensive.",
        ],
        note: {
          kind: "limit",
          text: "YAGNI assumes code that is easy to change later. What keeps that assumption true, and how do you find presumptive code already in?",
        },
      },
      {
        keyword: "Speculative Generality",
        title: "What YAGNI relies on, and what a tool can find",
        scene: "deadcode",
        body: [
          "Fowler writes that yagni only applies to capabilities built into the software to support a presumptive feature, and does not apply to effort to make the software easier to modify. Refactoring isn't a violation because it makes the code more malleable, and self-testing code and [continuous delivery](continuous-delivery) are enabling practices for evolutionary design; without them, he writes, yagni turns from a beneficial practice into a curse.",
          "Refactoring.Guru lists an unused class, method, field or parameter as the code smell **Speculative Generality**, and makes an exception for frameworks, where it is reasonable to create functionality not used in the framework itself.",
          "This entry's config example runs deadcode, which reports functions no main function reaches, in GitHub Actions. In the recorded run, deadcode reported 0 functions in the simple state and 2 in the plugin state, Formats and FieldsByName, which only tests call. It did not report Register and Lookup, which main goes through, or the interface method ContentType, which main never calls; types such as Exporter and Options are outside what it checks.",
        ],
      },
    ],
  },
};
