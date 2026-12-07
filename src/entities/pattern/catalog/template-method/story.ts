import type { SceneId } from "@/entities/pattern/catalog/template-method/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/template-method.tsv
// 기록한 실행: research/verify/template-method/run.sh (results.tsv, recordedRuns.ts)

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
        term: "알고리즘 골격",
        gloss: "단계의 순서를 정해 두고 그 순서대로 각 단계를 부르는 상위 흐름입니다.",
      },
      {
        term: "템플릿 메서드",
        gloss:
          "골격을 한 연산에 두고 일부 단계만 하위 클래스나 넘겨받은 단계 객체에 맡기는 패턴입니다.",
      },
      {
        term: "할리우드 원칙",
        gloss: "골격이 단계를 부르고 단계는 골격을 부르지 않는 뒤집힌 제어 구조입니다.",
      },
      {
        term: "훅 메서드",
        gloss: "기본 동작이 있어 하위에서 재정의해도 되고 하지 않아도 되는 단계입니다.",
      },
      {
        term: "임베딩",
        gloss:
          "Go에서 다른 타입을 이름 없는 필드로 넣어 그 메서드를 바깥 타입의 메서드로 올리는 문법입니다.",
      },
      {
        term: "전략",
        gloss: "알고리즘 전체를 객체로 감싸 위임으로 바꿔 끼우는 패턴입니다.",
        slug: "strategy",
      },
    ],
    chapters: [
      {
        keyword: "알고리즘 골격",
        title: "작업마다 가져오기 함수를 통째로 복사하기",
        scene: "copied",
        body: [
          "가져오기 작업은 형식이 달라도 순서가 같습니다. 파일을 열고, 파싱하고, 행을 검증하고, 저장하고, 닫은 뒤 결과를 보고합니다. 이 순서가 **알고리즘 골격**입니다. 가장 단순한 구현은 users.csv, orders.json, products.tsv마다 다섯 단계를 함수 하나에 모두 적습니다.",
          "Node 24로 한 머신에서 돌린 로컬 실행입니다. 기록한 실행에서 세 파일은 의미 있는 줄이 57줄이었고, 그중 10줄이 세 파일에 글자 그대로 똑같았습니다. 57줄 중 30줄이 같은 줄의 반복입니다. 형식마다 다른 것은 parse와 validate 단계뿐입니다.",
        ],
        note: {
          kind: "limit",
          text: "골격에 버그가 있으면 복사본마다 따로 고쳐야 합니다. 그렇다면 골격은 한 곳에 두고 작업마다 다른 단계만 채우게 하면 어떨까요?",
        },
      },
      {
        keyword: "템플릿 메서드",
        title: "골격은 한 곳에 두고 다른 단계만 채우기",
        scene: "fix",
        body: [
          "GoF는 **템플릿 메서드**의 의도를 한 연산 안에 알고리즘의 골격을 정의하고 일부 단계를 하위 클래스로 미루는 것이라고 설명합니다. 변하지 않는 부분은 한 번만 구현하고, 하위 클래스들의 공통 동작을 한 곳에 모아 코드 중복을 피할 때 쓰라고 합니다. 이 항목의 TypeScript 예제에서는 __runImport__ 함수가 골격이고, 작업은 parse와 validate를 담은 단계 객체만 넘깁니다.",
          "기록한 실행에는 parse가 실패하면 source를 닫지 않는 버그가 있었습니다. 작업마다 테스트 4개씩 12개를 돌리자 두 구조 모두 9개가 통과하고 닫기 테스트 3개가 실패했습니다. finally에서 닫도록 고칠 때 복사한 구조는 파일 3개를 공백 변경을 빼고 15줄, 골격 구조는 importJob.ts 하나를 5줄 고쳤습니다. 고친 뒤에는 둘 다 12개를 통과했습니다. 골격 구조의 세 단계 파일에 공통으로 남은 줄은 2줄이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "골격이 흐름을 쥐므로 작업은 골격이 정한 단계만 바꿀 수 있습니다. GoF는 Sweet(1985)를 인용해 이 뒤집힌 제어 구조를 **할리우드 원칙**(Don't call us, we'll call you)이라고도 부른다고 적습니다. 상속으로 구현하면 하위 클래스는 단계가 아닌 메서드도 재정의할 수 있습니다. 그렇다면 그 상태에서 기반 클래스를 고치면 어떻게 될까요?",
        },
      },
      {
        keyword: "훅 메서드",
        title: "재정의해도 되는 단계를 훅으로 정하기",
        scene: "fragile",
        body: [
          "GoF는 템플릿 메서드가 어느 연산이 **훅 메서드**(재정의해도 되는 것)이고 어느 연산이 추상 연산(반드시 재정의해야 하는 것)인지 밝혀야 한다고 말합니다. 템플릿 메서드 자체는 재정의하지 말아야 한다고도 적습니다. GoF 1장은 상속이 하위 클래스를 부모 구현의 세부에 노출하므로 부모 구현이 바뀌면 하위 클래스도 바뀌어야 한다고 설명하고, 클래스 상속보다 객체 합성을 쓰라고 권합니다.",
          "기록한 실행에서 주문 가져오기 하위 클래스는 저장할 때마다 감사 기록을 남기려고 save와 saveAll을 둘 다 재정의했습니다. 기반 클래스의 run()이 행마다 save를 부르다가 saveAll을 한 번 부르도록 14줄 바뀌자, 기반 클래스의 자체 테스트는 그대로 주문 3건을 저장했지만 감사 기록은 3건에서 6건이 됐습니다. 하위 클래스 파일은 한 줄도 바뀌지 않았습니다. 골격이 저장된 행마다 onSaved 훅을 부르는 구조는 같은 변경 뒤에도 3건이었습니다.",
          "이름이 바뀌어도 비슷한 일이 생깁니다. 기반 클래스가 훅 이름을 beforeSave에서 beforeInsert로 바꾸자 tsc 오류는 0개였고, 통화를 채우던 하위 클래스의 훅이 불리지 않아 주문 3건 모두 통화가 비었습니다. TypeScript의 __noImplicitOverride__를 켜고 override를 적은 코드에서는 같은 이름 변경이 TS4113 오류로 막혔습니다.",
        ],
        note: {
          kind: "limit",
          text: "상속으로 만든 골격은 하위 클래스와 구현을 나눠 가집니다. Go에는 상속이 없습니다. 그렇다면 Go에서는 골격과 단계를 어떻게 나눌까요?",
        },
      },
      {
        keyword: "임베딩",
        title: "상속 없이 단계를 함수나 인터페이스로 넘기기",
        scene: "go",
        body: [
          "Go FAQ는 Go에 타입 계층이 없고, 타입은 메서드만 맞으면 인터페이스를 자동으로 만족한다고 설명합니다. 그래서 골격은 함수가 되고 단계는 함수 필드를 가진 struct나 인터페이스로 넘깁니다. 표준 라이브러리의 sort.Sort가 이 모양입니다. 정렬 알고리즘은 고정이고 호출자는 sort.Interface의 Len, Less, Swap을 채웁니다. sort 문서는 많은 경우 더 새로운 slices.SortFunc가 쓰기 편하고 빠르다고 적습니다.",
          "**임베딩**은 하위 클래스가 아닙니다. Effective Go는 임베딩한 타입의 메서드가 바깥 타입의 메서드가 되지만, 호출될 때 수신자는 안쪽 타입이라고 설명합니다. 기록한 실행에서 같은 TSV 4줄을 넣자 함수 struct와 인터페이스는 3행을 가져오고 1행을 건너뛰었습니다. BaseJob을 임베딩하고 Parse를 다시 정의한 TSVJob은 Run에서 BaseJob의 CSV 파서가 돌아 첫 줄에서 bad line 오류로 멈췄고, 바깥 Parse는 0번 불렸습니다. 같은 값을 Steps 인터페이스로 넘기면 바깥 Parse가 1번 불리고 3행을 가져왔습니다.",
          "단계 하나가 아니라 알고리즘 전체를 바꿔야 한다면 **전략**을 씁니다. GoF는 템플릿 메서드는 상속으로 알고리즘의 일부를, 전략은 위임으로 알고리즘 전체를 바꾼다고 구분합니다. 템플릿 메서드가 한 단계로 [팩토리 메서드](factory-method)를 부르는 경우도 흔하다고 적습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Algorithm skeleton",
        gloss: "The top-level flow that fixes the order of the steps and calls each one in turn.",
      },
      {
        term: "Template method",
        gloss:
          "A pattern that keeps the skeleton in one operation and leaves some steps to subclasses or to a steps object passed in.",
      },
      {
        term: "Hollywood principle",
        gloss:
          "The inverted control structure where the skeleton calls the steps, never the reverse.",
      },
      {
        term: "Hook method",
        gloss: "A step with default behaviour that a subclass may override or leave alone.",
      },
      {
        term: "Embedding",
        gloss:
          "Go syntax that puts a type in as an unnamed field and promotes its methods to the outer type.",
      },
      {
        term: "Strategy",
        gloss: "A pattern that wraps a whole algorithm in an object and swaps it by delegation.",
        slug: "strategy",
      },
    ],
    chapters: [
      {
        keyword: "Algorithm skeleton",
        title: "Copy the whole import function per job",
        scene: "copied",
        body: [
          "Import jobs follow the same order whatever the format: open the file, parse it, validate the rows, save them, close the file and report. That order is the **algorithm skeleton**. The simplest implementation writes all five steps into one function for each of users.csv, orders.json and products.tsv.",
          "These are local runs on one machine with Node 24. In the recorded run the three files had 57 meaningful lines, and 10 of them were the same, character for character, in all three files. 30 of the 57 lines are repeats of the same lines. Only the parse and validate steps differ per format.",
        ],
        note: {
          kind: "limit",
          text: "A bug in the skeleton has to be fixed in every copy separately. So what if the skeleton lived in one place and each job filled in only the steps that differ?",
        },
      },
      {
        keyword: "Template method",
        title: "Keep the skeleton in one place, fill in the steps",
        scene: "fix",
        body: [
          "GoF state the intent of the **template method** as defining the skeleton of an algorithm in an operation, deferring some steps to subclasses. They use it to implement the invariant parts of an algorithm once, and to factor common behaviour among subclasses into one class to avoid code duplication. In this entry's TypeScript example __runImport__ is the skeleton, and each job passes only a steps object with parse and validate.",
          "The recorded run had a bug: when parse threw, the source was never closed. Running 4 tests per job, 12 in all, both shapes passed 9 and failed the 3 close tests. Fixing it with a finally edited 3 files, 15 lines ignoring whitespace, in the copied shape, and importJob.ts only, 5 lines, in the skeleton shape. Both passed all 12 after the fix. The three step files of the skeleton shape had 2 lines left in common.",
        ],
        note: {
          kind: "cost",
          text: "The skeleton holds the flow, so a job can change only the steps the skeleton offers. GoF note, citing Sweet (1985), that this inverted control structure is sometimes called the **Hollywood principle**: Don't call us, we'll call you. Built with inheritance, a subclass can also override methods that are not steps. So what happens when the base class changes then?",
        },
      },
      {
        keyword: "Hook method",
        title: "Name the steps that may be overridden as hooks",
        scene: "fragile",
        body: [
          "GoF say it is important for template methods to specify which operations are **hook methods** (may be overridden) and which are abstract operations (must be overridden). They also say the template method itself should not be overridden. Chapter 1 of GoF explains that inheritance exposes a subclass to details of its parent's implementation, so a change in the parent's implementation forces the subclass to change, and advises favouring object composition over class inheritance.",
          "In the recorded run, an orders import subclass overrode both save and saveAll to write one audit entry per saved order. When a 14-line change made the base class's run() call saveAll once instead of save per row, the base class's own test still saved 3 orders, but the audit count went from 3 to 6. The subclass file did not change by a line. With the skeleton calling an onSaved hook per saved row, the same change left the count at 3.",
          "A rename does something similar. When the base class renamed its hook from beforeSave to beforeInsert, tsc reported 0 errors, the subclass hook that filled in the currency never ran, and all 3 orders were saved without one. With TypeScript's __noImplicitOverride__ on and override written on the subclass, the same rename failed with a TS4113 error.",
        ],
        note: {
          kind: "limit",
          text: "A skeleton built with inheritance shares its implementation with the subclasses. Go has no inheritance. So how does Go split a skeleton from its steps?",
        },
      },
      {
        keyword: "Embedding",
        title: "Pass the steps as functions or an interface, without inheritance",
        scene: "go",
        body: [
          "The Go FAQ says Go has no type hierarchy, and a type satisfies any interface whose methods it has, automatically. So the skeleton becomes a function, and the steps come in as a struct of function fields or as an interface. The standard library's sort.Sort has this shape: the sorting algorithm is fixed and the caller fills in Len, Less and Swap of sort.Interface. The sort docs note that in many situations the newer slices.SortFunc is more ergonomic and runs faster.",
          "**Embedding** is not subclassing. Effective Go says the methods of an embedded type become methods of the outer type, but when they are invoked the receiver is the inner type. In the recorded run, on the same four TSV lines, the struct of functions and the interface imported 3 rows and skipped 1. TSVJob, which embeds BaseJob and redefines Parse, ran BaseJob's CSV parser from Run and stopped on the first line with a bad line error; the outer Parse was called 0 times. Passing the same value as the Steps interface called the outer Parse once and imported 3 rows.",
          "When the whole algorithm has to change rather than one step, use a **strategy**. GoF draw the line this way: template methods use inheritance to vary part of an algorithm, strategies use delegation to vary the entire algorithm. They also note that a template method often calls a [factory method](factory-method) as one of its steps.",
        ],
      },
    ],
  },
};
