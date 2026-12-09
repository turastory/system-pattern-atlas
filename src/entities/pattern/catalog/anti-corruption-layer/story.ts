import type { SceneId } from "@/entities/pattern/catalog/anti-corruption-layer/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/anti-corruption-layer.tsv
// 기록한 실행: research/verify/anti-corruption-layer/run.sh (results.tsv, recordedRuns.ts)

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
        term: "컨포미스트",
        gloss: "하위 팀이 번역 없이 상위 팀의 모델을 그대로 따르는 컨텍스트 사이 관계입니다.",
      },
      {
        term: "부패 방지 계층",
        gloss:
          "하위 쪽이 상위 시스템의 기능을 자기 도메인 모델의 말로 받도록 두 모델 사이를 번역하는 격리 계층입니다.",
      },
      {
        term: "퍼사드",
        gloss: "복잡한 하위 시스템 앞에 단순한 입구 하나를 두는 패턴입니다.",
        slug: "facade",
      },
      {
        term: "어댑터",
        gloss: "맞지 않는 인터페이스를 클라이언트가 기대하는 인터페이스로 바꿔 주는 패턴입니다.",
        slug: "adapter",
      },
      {
        term: "번역 테스트",
        gloss:
          "레거시 레코드 사례가 내 모델로 바르게 바뀌는지 계층 한곳에서 확인하는 테스트입니다.",
      },
    ],
    chapters: [
      {
        keyword: "컨포미스트",
        title: "레거시 주문 모델을 서비스 코드가 그대로 쓰기",
        scene: "direct",
        body: [
          "새 주문 서비스가 레거시 주문 API를 불러 씁니다. 레거시 레코드는 상태를 01, 02 같은 코드로, 금액을 달러 단위 부동소수로, 이름을 성과 이름을 합친 한 필드로, 날짜를 YYYYMMDD 문자열로 줍니다. 가장 쉬운 길은 이 모델을 서비스 코드가 그대로 받는 것입니다.",
          "Evans는 상위 모델을 그대로 따르는 관계를 **컨포미스트**라고 부릅니다. 번역이 없어 통합이 크게 단순해지지만, 하위 쪽 설계는 상위 모델에 묶입니다.",
          "이 항목의 기록은 TypeScript로 작은 lab을 만들고 컴파일러로 셌습니다. 서비스 파일 5개가 모두 레거시 필드를 읽었고, 읽는 곳은 17곳이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "레거시 필드의 뜻이 서비스 코드 17곳에 흩어졌습니다. 레거시 API가 필드 하나를 바꾸면 어떻게 될까요?",
        },
      },
      {
        keyword: "모델 오염",
        title: "레거시 필드 하나가 바뀌면 서비스 파일 네 개가 깨지는 문제",
        scene: "changeDirect",
        body: [
          "레거시 팀이 상태 필드 ORD_ST의 이름을 ORD_STAT으로 바꿉니다. 기록한 실행에서 직접 읽는 변형은 오류 5개가 서비스 파일 4개에 났습니다. 금액을 부동소수 대신 19.99 같은 문자열로 보내게 바꾸자 파일 3개에 오류 3개가 났습니다.",
          "Evans는 상위 시스템과의 큰 인터페이스가 하위 모델의 의도를 덮어, 하위 모델이 상위 모델을 닮도록 그때그때 바뀐다고 씁니다. Microsoft는 레거시의 복잡한 스키마나 낡은 API를 지원하다 보면 깔끔하게 설계할 수 있었던 새 애플리케이션이 오염된다고 설명합니다. 직접 통제하지 않는 외부 시스템도 같습니다.",
        ],
        note: {
          kind: "limit",
          text: "변경이 레거시 필드를 읽는 모든 곳으로 번집니다. 그렇다면 레거시 모델을 읽는 곳을 한곳으로 모으면 어떨까요?",
        },
      },
      {
        keyword: "부패 방지 계층",
        title: "번역을 한 계층에 모으기",
        scene: "changeAcl",
        body: [
          "**부패 방지 계층**은 하위 쪽이 상위 시스템의 기능을 자기 도메인 모델의 말로 받도록 둘 사이에 두는 격리 계층입니다. Evans는 이 계층이 상위 시스템의 기존 인터페이스로 말하므로 상위 시스템을 거의 고치지 않고, 안에서 필요한 방향으로 두 모델을 번역한다고 씁니다. Microsoft는 이 계층을 **퍼사드**나 **어댑터**로 구현하고, 애플리케이션 안의 구성 요소나 독립 서비스로 둘 수 있다고 설명합니다.",
          "lab의 두 번째 변형에서 서비스 코드는 자기 Order 모델만 읽고, acl/fromLegacy.ts 한 파일이 레거시 필드 8곳을 읽어 Order로 바꿉니다. 같은 상태 필드 변경에 오류 4개가 났고, 모두 번역 함수와 그 테스트 데이터 cases.ts에 있었습니다. 서비스 파일은 0개였습니다. 금액 변경도 계층에만 오류 3개를 냈고, 그중 2개는 cases.ts였습니다.",
        ],
        note: {
          kind: "cost",
          text: "번역 함수 23줄과 Order 모델 11줄이 늘었습니다. Microsoft는 계층이 호출에 지연을 더하고 따로 운영할 서비스가 될 수 있다고 적습니다. 번역이 한곳에 모였다면 번역이 틀려도 한곳에서 틀립니다. 이것은 어떻게 쓸 수 있을까요?",
        },
      },
      {
        keyword: "번역 테스트",
        title: "부동소수 금액 버그를 한곳에서 잡기",
        scene: "bug",
        body: [
          "레거시 금액 19.99를 센트로 바꾸려고 Math.floor(AMT * 100)를 쓰면 1998이 나옵니다. 19.99 * 100이 이진 부동소수로 1998.9999999999998이기 때문입니다. 기록한 실행에서 $0.01부터 $100.00까지 금액 10,000개 중 573개가 1센트 적게 나왔습니다.",
          "직접 읽는 변형에는 이 변환이 청구서, 환불, 일일 매출 세 곳에 복사되어 있었고, 세 곳 모두 573개를 틀렸습니다. 고치려면 파일 3개를 고쳐야 했습니다. 계층 변형은 번역 함수 한 곳에서 틀렸고, 계층의 테스트 사례 2개 중 19.99 사례가 실패해 버그를 드러냈습니다. Math.round로 한 곳을 고치자 사례와 금액 10,000개가 모두 맞았습니다.",
          "모르는 값도 한곳에서 막힙니다. 레거시가 처음 보는 상태 코드 03을 보내자 계층은 예외를 냈고, 직접 읽는 변형의 이메일은 그 주문이 취소됐다고 안내했습니다. Microsoft는 신뢰 수준이 다를 수 있는 이 경계에서 입력을 검증하라고 합니다.",
        ],
        note: {
          kind: "limit",
          text: "계층은 모든 코드가 그 계층을 거칠 때만 효과가 있습니다. 누군가 레거시 타입을 직접 import하면 첫 장으로 돌아갑니다. 경계는 어떻게 지킬까요?",
        },
      },
      {
        keyword: "경계 유지",
        title: "계층 밖의 import를 막고 계층의 수명 정하기",
        scene: "boundary",
        body: [
          "이 항목의 설정 예시는 ESLint no-restricted-imports로 src/acl 밖의 파일이 레거시 API를 import하면 오류를 냅니다. 기록한 실행에서 직접 읽는 변형은 서비스 파일 5개가 모두 걸렸고, 계층 변형은 0개였습니다.",
          "Microsoft와 AWS는 계층이 이전 전략의 일부라면, 계속 둘지 레거시 기능을 다 옮긴 뒤 걷어 낼지를 정하라고 합니다. [스트랭글러 피그](strangler-fig)로 기능을 옮기는 동안 둔 계층은 옛 시스템이 사라지면 걷어 냅니다. Patterns of Legacy Displacement의 예에서 외부 물류 파트너 시스템 앞의 계층은 계속 남습니다.",
          "Evans는 이 계층을 컨텍스트 사이 관계의 하나로 둡니다. 경계를 어디에 그을지는 [바운디드 컨텍스트](bounded-context)가 다룹니다. 한 하위 시스템이 많은 시스템과 통합해야 한다면, Evans는 상대마다 번역기를 맞추는 대신 그 하위 시스템이 공개 프로토콜(open-host service)을 열라고 제안합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Conformist",
        gloss:
          "A relationship between contexts in which the downstream team adheres to the upstream team's model with no translation.",
      },
      {
        term: "Anticorruption layer",
        gloss:
          "An isolating layer that translates between two models so a downstream side gets an upstream system's functionality in terms of its own domain model.",
      },
      {
        term: "Facade",
        gloss: "A pattern that puts one simple entry point in front of a complex subsystem.",
        slug: "facade",
      },
      {
        term: "Adapter",
        gloss:
          "A pattern that converts an interface that doesn't fit into the one a client expects.",
        slug: "adapter",
      },
      {
        term: "Translation tests",
        gloss:
          "Tests in the one layer that check sample legacy records turn into the right objects of your own model.",
      },
    ],
    chapters: [
      {
        keyword: "Conformist",
        title: "Service code uses the legacy order model as it is",
        scene: "direct",
        body: [
          "A new order service calls a legacy order API. The legacy record gives the status as codes like 01 and 02, the amount as dollars in a float, the name as one field holding family and given name, and the date as a YYYYMMDD string. The easiest path is for the service code to take this model as it is.",
          "Evans calls adhering to the upstream model a **conformist** relationship. With no translation, integration becomes much simpler, but the downstream design is bound to the upstream model.",
          "The recorded runs for this entry built a small TypeScript lab and counted with the compiler. All 5 service files read legacy fields, in 17 places.",
        ],
        note: {
          kind: "limit",
          text: "The meaning of the legacy fields is spread over 17 places in the service code. What happens when the legacy API changes one field?",
        },
      },
      {
        keyword: "Model corruption",
        title: "One legacy field changes and four service files break",
        scene: "changeDirect",
        body: [
          "The legacy team renames the status field ORD_ST to ORD_STAT. In the recorded run, the variant that reads it directly got 5 errors in 4 service files. Sending the amount as a string like 19.99 instead of a float gave 3 errors in 3 files.",
          "Evans writes that a large interface with an upstream system can overwhelm the intent of the downstream model, causing it to be modified to resemble the other system's model in an ad hoc fashion. Microsoft explains that supporting a legacy system's convoluted schemas or obsolete APIs corrupts what might otherwise be a cleanly designed modern application. The same holds for any external system your team doesn't control.",
        ],
        note: {
          kind: "limit",
          text: "A change spreads to every place that reads legacy fields. So what if those reads were gathered in one place?",
        },
      },
      {
        keyword: "Anticorruption layer",
        title: "Gather the translation in one layer",
        scene: "changeAcl",
        body: [
          "An **anticorruption layer** is an isolating layer that gives the downstream side the upstream system's functionality in terms of its own domain model. Evans writes that it talks to the other system through its existing interface, requiring little or no modification to it, and internally translates in one or both directions between the two models. Microsoft describes implementing it as a **facade** or an **adapter**, as a component within the application or as an independent service.",
          "In the lab's second variant the service code reads only its own Order model, and one file, acl/fromLegacy.ts, reads the legacy fields in 8 places and builds an Order. The same status change gave 4 errors, all in the translator and its test data, cases.ts, and 0 in service files. The amount change also gave 3 errors in the layer only, 2 of them in cases.ts.",
        ],
        note: {
          kind: "cost",
          text: "It added a 23-line translator and an 11-line Order model. Microsoft notes that the layer adds latency to calls and can become another service to run. With the translation in one place, a wrong translation is also wrong in one place. How can that be used?",
        },
      },
      {
        keyword: "Translation tests",
        title: "Catch a floating-point money bug in one place",
        scene: "bug",
        body: [
          "Turning the legacy amount 19.99 into cents with Math.floor(AMT * 100) gives 1998, because 19.99 * 100 is 1998.9999999999998 in binary floating point. In the recorded run, 573 of the 10,000 amounts from $0.01 to $100.00 came out one cent short.",
          "In the direct variant the conversion was copied into three places, the invoice, the refund and the daily revenue, and all three got the same 573 wrong. Fixing it meant editing 3 files. In the layer variant it was wrong in the translator only, and one of the layer's 2 test cases, the 19.99 one, failed and exposed it. One fix to Math.round made the cases and all 10,000 amounts right.",
          "Unknown values stop in one place too. When the legacy system sent a status code it had never sent before, 03, the layer threw, while the direct variant's email told the customer the order was cancelled. Microsoft suggests enforcing input validation at this boundary, since the two systems may have different trust levels.",
        ],
        note: {
          kind: "limit",
          text: "The layer works only while all code goes through it. One direct import of the legacy types and you are back at the first chapter. How is the boundary kept?",
        },
      },
      {
        keyword: "Keeping the boundary",
        title: "Block imports around the layer and decide how long it lives",
        scene: "boundary",
        body: [
          "This entry's config example uses ESLint no-restricted-imports to fail when a file outside src/acl imports the legacy API. In the recorded run all 5 service files of the direct variant were flagged, and 0 in the layer variant.",
          "Microsoft and AWS ask you to decide, when the layer is part of a migration, whether it is permanent or retired once all legacy functionality has moved. A layer kept while moving features with the [strangler fig](strangler-fig) pattern goes away with the old system. In the Patterns of Legacy Displacement example, the layer in front of an external logistics partner system endures.",
          "Evans places the layer among the relationships between contexts; where to draw the boundaries is the subject of [bounded context](bounded-context). When a subsystem has to be integrated with many others, Evans suggests that instead of customizing a translator for each, it open a protocol to all who need to integrate (open-host service).",
        ],
      },
    ],
  },
};
