import type { SceneId } from "@/entities/pattern/catalog/conways-law/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/conways-law.tsv
// 기록한 실행: research/verify/conways-law/run.sh (results.tsv, recordedRuns.ts). lab은 모델입니다.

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
        term: "콘웨이의 법칙",
        gloss:
          "시스템을 설계하는 조직은 그 조직의 소통 구조를 본뜬 구조의 설계를 만든다는 Melvin Conway의 관찰입니다.",
      },
      {
        term: "준동형",
        gloss:
          "구조를 보존하는 대응입니다. Conway는 시스템의 그래프에서 설계 조직의 그래프로 가는 준동형이 있다고 썼습니다.",
      },
      {
        term: "미러링 가설",
        gloss: "제품의 구조가 그것을 만든 조직의 구조를 닮는다는 가설입니다.",
      },
      {
        term: "전파 비용",
        gloss:
          "임의의 요소 하나를 바꿀 때 직접 또는 간접으로 영향받을 수 있는 요소의 평균 비율입니다.",
      },
      {
        term: "소통 구조",
        gloss:
          "누가 누구와 실제로 이야기하는지의 구조입니다. 지휘 계통으로만 소통하게 할수록 조직도를 닮습니다.",
      },
      {
        term: "역 콘웨이 전략",
        gloss: "원하는 소프트웨어 구조가 나오도록 개발 조직의 구조를 먼저 바꾸는 방법입니다.",
      },
    ],
    chapters: [
      {
        keyword: "콘웨이의 법칙",
        title: "조직의 소통 구조를 시스템이 따라 하기",
        scene: "layer",
        body: [
          "Melvin Conway는 1968년 글에서 두 하위 시스템이 서로 통신하면 그것을 설계한 두 그룹이 인터페이스 명세를 협상하고 합의했어야 한다고 논증했습니다. 시스템의 그래프에서 설계 조직의 그래프로 가는 **준동형**이 있다는 결론이고, 그는 뒤에 이 논지를 시스템을 설계하는 조직은 소통 구조를 본뜬 설계를 만든다고 요약했습니다. 이것이 **콘웨이의 법칙**입니다.",
          "이 항목의 lab은 그 논증을 그대로 옮긴 모델입니다. catalog, order, payment 세 도메인에 ui, api, db가 하나씩 있고, 시드로 정한 기능 요청 300개를 조직마다 만듭니다. 한 팀 안의 호출은 내부 의존이 되고, 소통 경로가 있는 두 팀 사이의 호출은 공개 인터페이스가 되고, 경로가 없으면 양쪽과 이야기하는 세 번째 팀을 거칩니다. 이 시뮬레이션에서 ui, api, db 팀이 만든 시스템은 공개 인터페이스 6개가 모두 ui와 api, api와 db 사이에 놓였습니다. 화면이 표를 바로 읽는 보고서 호출 49번은 모두 api 팀을 거쳐, 화면이 DB를 직접 부르는 의존은 하나도 생기지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 한 팀이 혼자 끝낸 기능은 0%였고, 기능 하나에 팀 사이 넘김이 평균 1.63번 있었습니다. 기능 단위로 팀을 나누면 어떻게 될까요?",
        },
      },
      {
        keyword: "미러링 가설",
        title: "같은 요구를 도메인 팀이 만들기",
        scene: "domain",
        body: [
          "Martin Fowler는 프런트엔드, 백엔드, DB처럼 층으로 나눈 팀이 층 구조를 지배적으로 만들고, 기능마다 층 사이 협업이 필요해 문제가 된다고 씁니다. 같은 기능 요청 300개를 catalog, order, payment 팀이 만들자, 이 시뮬레이션에서 84%의 기능을 한 팀이 혼자 끝냈고 기능당 넘김은 0.203번이었습니다. 공개 인터페이스는 이제 층 사이가 아니라 도메인 사이에 놓였습니다.",
          "MacCormack, Rusnak, Baldwin은 같은 기능의 제품을 상용 회사와 오픈소스 커뮤니티가 만든 짝 5개를 비교해 **미러링 가설**을 검증했습니다. 모든 짝에서 느슨하게 결합된 조직의 제품이 더 모듈화되어 있었고, **전파 비용**의 차이는 최대 8배였습니다. Linux는 약 7%, Solaris는 22% 넘게 나왔습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 조직에서 catalog 팀과 payment 팀 사이에는 소통 경로가 없습니다. payment가 catalog의 기능을 써야 하면 어떻게 될까요?",
        },
      },
      {
        keyword: "소통 경로",
        title: "소통 경로가 없는 설계 대안이 사라지기",
        scene: "detour",
        body: [
          "Conway는 설계 팀을 어떻게 조직하든 필요한 소통 경로가 없어서 효과적으로 추구할 수 없는 설계 대안이 생긴다고 썼습니다. 조직되어 있으면서 편향되지 않은 설계 그룹은 없다는 뜻입니다.",
          "이 시뮬레이션에서 payment api가 catalog api를 불러야 하는 호출 13번은 모두 order 팀의 api를 거쳤습니다. 시스템에는 payment에서 order로 가는 의존이 생겼고, 전파 비용은 0.4198로 이 경로가 없는 시스템의 0.3704보다 높았습니다.",
        ],
        note: {
          kind: "limit",
          text: "조직도는 그대로 두고 두 팀이 직접 이야기할 길만 열면 어떻게 될까요? 법칙이 말하는 것은 조직도가 아니라 **소통 구조**입니다.",
        },
      },
      {
        keyword: "소통 구조",
        title: "조직도가 아니라 실제 소통 경로 따르기",
        scene: "chat",
        body: [
          "Conway는 조직의 규약이 지휘 계통으로 소통을 제한하는 만큼 소통 구조가 관리 구조를 닮는다고 썼습니다. Fowler는 원격 근무에서도 콘웨이의 법칙은 적용되지만 온라인 소통 패턴을 따르고, 시간대는 여전히 큰 영향을 준다고 덧붙입니다.",
          "같은 도메인 조직에 catalog와 payment 사이 채팅 경로만 더하자, 이 시뮬레이션에서 우회는 0번이 되고 payment api가 catalog api를 바로 불렀습니다. 기능당 넘김은 0.16번, 전파 비용은 0.3704였습니다. 조직도는 바뀌지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "원하는 구조가 있다면 조직과 소통 경로를 먼저 바꾸면 될까요? 이 아이디어가 **역 콘웨이 전략**입니다.",
        },
      },
      {
        keyword: "역 콘웨이 전략",
        title: "조직을 먼저 바꿔 구조를 이끌기와 그 한계",
        scene: "reorg",
        body: [
          "Fowler에 따르면 **역 콘웨이 전략**(inverse Conway maneuver)은 Jonny LeRoy와 Matt Simons가 2010년 12월 Cutter IT Journal 글에서 이름 붙였습니다. 비즈니스 역량 중심의 오래가는 작은 팀이 독립적으로 배포하는 서비스를 만들게 하는 방식으로 [마이크로서비스](microservices)에서 자주 이야기되고, Fowler는 도메인 주도 설계의 [바운디드 컨텍스트](bounded-context)가 이런 팀 경계를 정하는 데 쓰인다고 씁니다.",
          "Fowler는 이 전략이 만능이 아니라고 덧붙입니다. 구조가 경직된 기존 시스템에서 조직만 바꾸면 개발자와 코드가 어긋나 개선에 마찰이 생긴다고 씁니다. 이 시뮬레이션에서 층 팀이 기능 150개를 만든 뒤 도메인 팀으로 개편하자, api 팀 안에서 만든 의존 3개가 이제 팀 경계를 넘었고 그중 payment에서 catalog로 가는 1개는 소통 경로가 없는 두 팀 사이에 남았습니다. 개편 뒤 기능 150개 가운데 24개가 이 의존을 지났습니다.",
          "이 항목의 설정 예시는 디렉터리마다 담당 팀을 정하는 CODEOWNERS이고, 코드 예시는 그 규칙으로 의존을 팀 안, 소통 경로가 있는 팀 사이, 없는 팀 사이로 나눕니다. Fowler는 시스템의 모듈 분해와 조직의 분해를 처음뿐 아니라 기업이 존재하는 내내 함께 해야 한다고 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Conway's law",
        gloss:
          "Melvin Conway's observation that an organization that designs a system produces a design whose structure is a copy of the organization's communication structure.",
      },
      {
        term: "Homomorphism",
        gloss:
          "A structure-preserving mapping. Conway wrote that there is a homomorphism from the graph of a system to the graph of its design organization.",
      },
      {
        term: "Mirroring hypothesis",
        gloss:
          "The hypothesis that products mirror the structure of the organizations that build them.",
      },
      {
        term: "Propagation cost",
        gloss:
          "The share of system elements that can be affected, on average, directly or indirectly, when one randomly chosen element changes.",
      },
      {
        term: "Communication structure",
        gloss:
          "Who actually talks to whom. The more protocol restricts communication to lines of command, the more it resembles the org chart.",
      },
      {
        term: "Inverse Conway Maneuver",
        gloss:
          "Changing the development organization's structure first to encourage the software architecture you want.",
      },
    ],
    chapters: [
      {
        keyword: "Conway's law",
        title: "The system copies the organization's communication structure",
        scene: "layer",
        body: [
          "In his 1968 article, Melvin Conway argued that if two subsystems communicate, the two design groups that designed them must have negotiated and agreed upon an interface specification. The conclusion is that there is a **homomorphism** from the graph of a system to the graph of its design organization, and he later summarized the thesis as: any organization that designs a system will produce a design whose structure is a copy of the organization's communication structure. This is **Conway's law**.",
          "This entry's lab is a model that encodes that argument. Three domains, catalog, order and payment, each have a ui, an api and a db, and every organization builds the same 300 feature requests fixed by a seed. A call inside one team becomes an internal dependency, a call between two teams with a channel becomes a published interface, and a call between teams with no channel goes through a third team that talks to both. In this simulation, the system built by ui, api and db teams had 6 published interfaces, all between ui and api or api and db. All 49 report calls from a screen to a table went through the api team, and no dependency from a screen straight to a db appeared.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation no feature was finished by one team alone, and each feature needed 1.63 handoffs between teams on average. What if the teams were split by feature instead?",
        },
      },
      {
        keyword: "Mirroring hypothesis",
        title: "Domain teams build the same requests",
        scene: "domain",
        body: [
          "Martin Fowler writes that teams organized by software layer, such as front-end, back-end and database, lead to dominant layered structures, which is problematic because each feature needs close collaboration between the layers. When catalog, order and payment teams built the same 300 requests, in this simulation one team finished 84% of the features alone, and handoffs fell to 0.203 per feature. The published interfaces now sit between domains, not between layers.",
          "MacCormack, Rusnak and Baldwin tested the **mirroring hypothesis** on five matched pairs of products with the same function, one built by a commercial firm and one by an open source community. In every pair the product of the loosely-coupled organization was more modular, and the difference in **propagation cost** was up to a factor of eight. Linux came out at around 7% and Solaris at over 22%.",
        ],
        note: {
          kind: "limit",
          text: "In this organization the catalog and payment teams have no channel between them. What happens when payment needs something from catalog?",
        },
      },
      {
        keyword: "Communication paths",
        title: "Design alternatives without a communication path disappear",
        scene: "detour",
        body: [
          "Conway wrote that, given any design team organization, there is a class of design alternatives which cannot be effectively pursued by such an organization because the necessary communication paths do not exist. Therefore there is no such thing as a design group which is both organized and unbiased.",
          "In this simulation, all 13 calls from the payment api to the catalog api went through the order team's api. The system gained a dependency from payment to order, and its propagation cost was 0.4198, against 0.3704 for the system without that path.",
        ],
        note: {
          kind: "limit",
          text: "What if the org chart stays and the two teams simply get a way to talk? The law is about the **communication structure**, not the org chart.",
        },
      },
      {
        keyword: "Communication structure",
        title: "Follow the real communication paths, not the org chart",
        scene: "chat",
        body: [
          "Conway wrote that to the extent organizational protocol restricts communication along lines of command, the communication structure of an organization will resemble its administrative structure. Fowler adds that remote-first working reduces the role of distance: Conway's law still applies, but it is based on the online communication patterns, and time zones still have a big effect.",
          "Adding only a chat channel between catalog and payment to the same domain organization, in this simulation detours fell to 0 and the payment api called the catalog api directly. Handoffs were 0.16 per feature and the propagation cost 0.3704. The org chart did not change.",
        ],
        note: {
          kind: "cost",
          text: "If you want a given architecture, can you change the organization and its channels first? That idea is the **Inverse Conway Maneuver**.",
        },
      },
      {
        keyword: "Inverse Conway Maneuver",
        title: "Change the organization first, and where that stops working",
        scene: "reorg",
        body: [
          "According to Fowler, the term **Inverse Conway Maneuver** was coined by Jonny LeRoy and Matt Simons in an article in the December 2010 issue of the Cutter IT Journal. It is often talked about in the world of [microservices](microservices), where small, long-lived, business-capability-centric teams build services that are deployed independently, and Fowler writes that the [bounded contexts](bounded-context) of Domain-Driven Design help define such team boundaries.",
          "Fowler adds that the maneuver isn't all-powerful. Changing the organization around an existing system with a rigid architecture is more likely to result in a mismatch between developers and code that adds friction to further enhancement. In this simulation, when layer teams that had built 150 features reorganized into domain teams, 3 dependencies made inside the api team now crossed team boundaries, and 1 of them, from payment to catalog, sat between two teams with no channel. 24 of the 150 features built after the reorganization went through one of them.",
          "This entry's config example is a CODEOWNERS file that names the team for each directory, and the code example uses those rules to sort dependencies into inside one team, between teams with a channel, and between teams without one. Fowler writes that the modular decomposition of a system and the decomposition of the development organization must be done together, not just at the beginning but throughout the life of an enterprise.",
        ],
      },
    ],
  },
};
