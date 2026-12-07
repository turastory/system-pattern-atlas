import type { SceneId } from "@/entities/pattern/catalog/bounded-context/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/bounded-context.tsv
// 기록한 실행: research/verify/bounded-context/run.sh (results.tsv, recordedRuns.ts)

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
        term: "바운디드 컨텍스트",
        gloss:
          "모델 하나가 적용되는 범위를 명시한 경계입니다. 보통 하위 시스템 하나나 팀 하나의 일이고, 경계 안에서는 용어와 모델을 엄격하게 맞춥니다.",
      },
      {
        term: "유비쿼터스 언어",
        gloss:
          "개발자와 도메인 전문가가 한 바운디드 컨텍스트 안에서 대화, 문서, 코드에 똑같이 쓰는 용어입니다.",
      },
      {
        term: "컨텍스트 맵",
        gloss:
          "프로젝트의 바운디드 컨텍스트들과 그 사이의 접점, 번역, 공유, 영향 관계를 그린 지도입니다.",
      },
      {
        term: "부패 방지 계층",
        gloss:
          "하위 컨텍스트가 상위 시스템의 기능을 자기 모델의 말로 받도록 둘 사이를 번역하는 격리 계층입니다.",
        slug: "anti-corruption-layer",
      },
      {
        term: "공유 커널",
        gloss:
          "두 팀이 함께 쓰기로 합의하고 경계를 그어 둔 작은 모델과 코드입니다. 상대 팀과 상의 없이 바꾸지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "도메인 모델",
        title: "고객 모델 하나를 모든 팀이 함께 쓰기",
        scene: "shared",
        body: [
          "청구 팀과 배송 팀이 모두 고객을 다룹니다. 처음에는 Customer 타입 하나를 두고 두 팀이 같이 씁니다. 필드를 한곳에서 관리하고, 고객이 무엇인지 한 번만 정의하면 됩니다.",
          "이 항목의 기록은 TypeScript로 작은 lab을 만들고 컴파일러로 셌습니다. 공유 Customer는 필드가 11개였고, 청구 코드가 그중 7개를, 배송 코드가 5개를 읽었습니다. 두 팀이 함께 읽는 필드는 name과 address 2개뿐이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "필드 대부분은 한 팀만 쓰는데, 모델은 두 팀의 요구를 모두 담습니다. 한 팀이 모델을 바꾸면 다른 팀의 코드는 어떻게 될까요?",
        },
      },
      {
        keyword: "통합 모델",
        title: "배송 팀의 변경이 청구 코드까지 깨뜨리는 문제",
        scene: "changeShared",
        body: [
          "배송 팀은 고객이 배송지를 여러 곳 둘 수 있게 하려고 address를 addresses 배열로 바꿉니다. 청구 팀은 청구서에 주소 하나를 찍고, 국가로 부가세율을 정합니다.",
          "기록한 실행에서 공유 Customer의 address를 addresses로 바꾸자 컴파일 오류 12개가 파일 5개에 났습니다. 그중 5개가 청구 쪽 invoice.ts와 tax.ts였습니다. 배송 팀의 요구 때문에 청구 팀이 코드를 고쳐야 합니다.",
          "Evans는 큰 프로젝트에는 여러 모델이 생길 수밖에 없고, 서로 다른 모델에 기반한 코드를 섞으면 소프트웨어가 버그가 많아지고 이해하기 어려워진다고 씁니다. Fowler가 인용한 Evans의 말대로, 큰 시스템의 도메인 모델을 완전히 하나로 통합하는 것은 실현 가능하지도 비용 효율적이지도 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "한 모델로 두 팀의 요구를 맞추면 변경이 경계를 넘어 번집니다. 그렇다면 모델이 적용되는 범위를 정하고 팀마다 자기 모델을 두면 어떨까요?",
        },
      },
      {
        keyword: "바운디드 컨텍스트",
        title: "문맥마다 모델을 따로 두기",
        scene: "changeContexts",
        body: [
          "**바운디드 컨텍스트**는 모델 하나가 적용되는 범위를 명시한 경계입니다. Evans는 팀 조직, 애플리케이션 안의 사용 범위, 코드베이스와 DB 스키마 같은 물리적 형태로 경계를 정하고, 경계 안에서는 모델의 개념과 용어를 엄격하게 맞추라고 합니다. Fowler는 DDD가 큰 모델을 여러 바운디드 컨텍스트로 나누고 그 관계를 명시해 다룬다고 정리합니다.",
          "lab의 두 번째 변형은 청구에 BillingAccount를, 배송에 Recipient를 둡니다. 같은 변경을 Recipient의 deliveryAddress에 하자 오류 8개가 파일 4개에 났습니다. 배송 파일에 7개, 배송 쪽 번역 함수에 1개였고, 청구 쪽은 0개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "모델이 셋이 되어 필드 선언이 BillingAccount 7개, Recipient 6개, 고객 가입 이벤트 5개로 늘었고, 번역 함수 두 파일 29줄이 생겼습니다. 그리고 같은 단어가 두 모델에서 다른 이름을 갖게 됩니다. 이것은 문제일까요?",
        },
      },
      {
        keyword: "유비쿼터스 언어",
        title: "같은 단어가 문맥마다 다른 뜻을 갖기",
        scene: "language",
        body: [
          "Fowler는 큰 조직의 부서마다 미묘하게 다른 어휘를 쓴다고 합니다. 그가 일한 전력 회사에서 meter는 부서마다 송전망과 장소의 연결, 송전망과 고객의 연결, 고장 나면 바꾸는 물리적 계량기를 뜻했습니다. 대화에서는 넘어가도 컴퓨터의 정밀한 세계에서는 넘어갈 수 없는 차이입니다. Customer와 Product 같은 다의어에서 이 혼란이 되풀이된다고 씁니다.",
          "Evans는 **유비쿼터스 언어**를 한 바운디드 컨텍스트 안에서 그림, 글, 말에 똑같이 쓰라고 하고, 언어가 바뀌면 모델이 바뀐 것이라고 봅니다. Microsoft도 컨텍스트마다 유비쿼터스 언어가 따로 있어 account 같은 같은 단어가 컨텍스트마다 다른 뜻을 가질 수 있다고 설명합니다. lab에서 주소는 청구에서 billingAddress 한 곳, 배송에서 deliveryAddresses 여러 곳이 됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "문맥이 나뉘어도 데이터는 오가야 합니다. 배송은 고객 가입 정보를 받아야 합니다. 그렇다면 다른 문맥의 모델을 받을 때 내 모델은 어떻게 지킬까요?",
        },
      },
      {
        keyword: "컨텍스트 맵",
        title: "경계에서 다른 문맥의 모델을 번역하기",
        scene: "translate",
        body: [
          "Evans는 **컨텍스트 맵**에 모든 바운디드 컨텍스트의 이름을 붙이고, 모델 사이 접점과 오가는 데이터의 명시적 번역, 공유하는 부분을 그리라고 합니다. 관계의 한 형태가 **부패 방지 계층**입니다. 하위 쪽이 상위 시스템의 기능을 자기 모델의 말로 받도록, 상위 시스템을 거의 고치지 않고 둘 사이를 번역하는 계층을 둡니다. 다른 형태인 **공유 커널**은 두 팀이 합의한 작은 모델과 코드를 함께 쓰고, 상의 없이 바꾸지 않습니다.",
          "lab에서 청구와 배송은 고객 가입 이벤트만 읽고, 각자의 번역 함수가 이벤트를 BillingAccount와 Recipient로 바꿉니다. 가입 팀이 fullName을 displayName으로 바꾸자 오류 2개가 번역 함수 두 개에만 났고, 청구와 배송의 나머지 파일은 0개였습니다. 공유 모델에서 name을 바꿨을 때는 오류 3개가 파일 3개에 퍼졌습니다.",
          "경계는 리뷰만으로는 지키기 어렵습니다. 이 항목의 설정 예시는 ESLint no-restricted-imports로 배송이 청구 파일을 import하거나 고객 문맥의 이벤트가 아닌 내부 파일을 import하면 오류를 냅니다. 서비스로 나눌 때는 이 경계가 [마이크로서비스](microservices)의 경계가 됩니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Bounded context",
        gloss:
          "An explicit boundary, typically a subsystem or one team's work, within which a particular model is defined and applies, and its terms are kept strictly consistent.",
      },
      {
        term: "Ubiquitous language",
        gloss:
          "The terms developers and domain experts use alike in talk, writing and code within one bounded context.",
      },
      {
        term: "Context map",
        gloss:
          "A map of a project's bounded contexts and the points of contact, translation, sharing and influence between them.",
      },
      {
        term: "Anticorruption layer",
        gloss:
          "An isolating layer that translates between two models so a downstream context gets an upstream system's functionality in terms of its own model.",
        slug: "anti-corruption-layer",
      },
      {
        term: "Shared kernel",
        gloss:
          "A small subset of the model and its code that two teams explicitly agree to share and do not change without consulting each other.",
      },
    ],
    chapters: [
      {
        keyword: "Domain model",
        title: "One customer model for every team",
        scene: "shared",
        body: [
          "The billing team and the shipping team both deal with customers. At first there is one Customer type that both teams use. Its fields live in one place, and what a customer is gets defined once.",
          "The recorded runs for this entry built a small TypeScript lab and counted with the compiler. The shared Customer had 11 fields; billing code read 7 of them and shipping code 5. Only 2 fields, name and address, were read by both teams.",
        ],
        note: {
          kind: "limit",
          text: "Most fields serve one team, yet the model carries both teams' needs. When one team changes the model, what happens to the other team's code?",
        },
      },
      {
        keyword: "Unified model",
        title: "A shipping change breaks billing code",
        scene: "changeShared",
        body: [
          "Shipping wants customers to have several delivery addresses, so it turns address into an addresses array. Billing prints one address on the invoice and picks the VAT rate by country.",
          "In the recorded run, changing address to addresses on the shared Customer gave 12 compiler errors in 5 files. 5 of them were on the billing side, in invoice.ts and tax.ts. Billing has to change its code for shipping's need.",
          "Evans writes that multiple models are inevitable on any large project, and that when code based on distinct models is combined, software becomes buggy, unreliable and difficult to understand. As Fowler quotes him, total unification of the domain model for a large system will not be feasible or cost-effective.",
        ],
        note: {
          kind: "limit",
          text: "One model serving two teams lets a change spill across the boundary. So what if we fixed where each model applies and gave each team its own?",
        },
      },
      {
        keyword: "Bounded context",
        title: "Give each context its own model",
        scene: "changeContexts",
        body: [
          "A **bounded context** is an explicit boundary within which a particular model applies. Evans says to set boundaries in terms of team organization, usage within specific parts of the application, and physical manifestations such as code bases and database schemas, and to keep model concepts and terms strictly consistent within them. Fowler summarizes that DDD deals with large models by dividing them into bounded contexts and being explicit about their interrelationships.",
          "The lab's second variant gives billing a BillingAccount and shipping a Recipient. The same change, made to Recipient's deliveryAddress, gave 8 errors in 4 files: 7 in shipping files, 1 in shipping's translator, and 0 on the billing side.",
        ],
        note: {
          kind: "cost",
          text: "With three models, field declarations grew to 7 in BillingAccount, 6 in Recipient and 5 in the sign-up event, plus two translator files of 29 lines. And the same word now has different names in two models. Is that a problem?",
        },
      },
      {
        keyword: "Ubiquitous language",
        title: "One word, a different meaning in each context",
        scene: "language",
        body: [
          "Fowler notes that different groups of people use subtly different vocabularies in different parts of a large organization. At an electricity utility he worked with, meter meant the connection between the grid and a location, the connection between the grid and a customer, or the physical meter that could be replaced if faulty. Such differences could be smoothed over in conversation but not in the precise world of computers, and he sees the confusion recur with polysemes like Customer and Product.",
          "Evans asks for a **ubiquitous language** used alike in diagrams, writing and especially speech within a bounded context, and recognizes that a change in the language is a change to the model. Microsoft also explains that each bounded context can have its own ubiquitous language, so the same word, like account, can mean different things in different contexts. In the lab the address became one billingAddress in billing and many deliveryAddresses in shipping.",
        ],
        note: {
          kind: "limit",
          text: "Even with separate contexts, data has to move: shipping needs the sign-up details. So how does a context keep its own model when it takes in another context's?",
        },
      },
      {
        keyword: "Context map",
        title: "Translate the other context's model at the boundary",
        scene: "translate",
        body: [
          "Evans asks for a **context map** that names every bounded context and describes the points of contact between models, outlining explicit translation for any communication and highlighting any sharing. One kind of relationship is the **anticorruption layer**: an isolating layer, needing little or no change to the upstream system, that gives the downstream side the upstream's functionality in terms of its own domain model. Another is the **shared kernel**: a small subset of the model and code that two teams agree to share and do not change without consultation.",
          "In the lab, billing and shipping read only the customer sign-up event, and each has a translator that turns it into a BillingAccount or a Recipient. When the sign-up team renamed fullName to displayName, 2 errors appeared, only in the two translators, and 0 in the rest of billing and shipping. Renaming name on the shared model spread 3 errors over 3 files.",
          "Review alone rarely holds a boundary. This entry's config example uses ESLint no-restricted-imports to fail when shipping imports a billing file, or when either imports anything from the customers context other than its events. When the code is split into services, these boundaries become the boundaries of [microservices](microservices).",
        ],
      },
    ],
  },
};
