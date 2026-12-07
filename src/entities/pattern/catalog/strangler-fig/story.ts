import type { SceneId } from "@/entities/pattern/catalog/strangler-fig/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/strangler-fig.tsv
// 기록한 실행: research/verify/strangler-fig/run.sh (results.tsv, recordedRuns.ts)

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
        term: "스트랭글러 퍼사드",
        gloss:
          "옛 시스템 앞에서 요청을 가로채, 엔드포인트마다 옛 시스템이나 새 시스템으로 보내는 프록시입니다.",
      },
      {
        term: "전환 아키텍처",
        gloss:
          "옛 시스템과 새 시스템이 함께 돌게 하려고 만들고, 이전이 끝나면 없애는 코드와 구성입니다.",
      },
      {
        term: "섀도 비교",
        gloss:
          "같은 읽기 요청을 두 시스템에 보내 사용자에게는 옛 답을 주고, 두 답이 다르면 기록하는 방법입니다.",
        slug: "dark-launch",
      },
      {
        term: "공유 데이터베이스",
        gloss: "이전하는 동안 옛 시스템과 새 시스템이 함께 읽고 쓰는 데이터베이스입니다.",
      },
      {
        term: "이중 쓰기",
        gloss: "같은 데이터를 옛 저장소와 새 저장소에 함께 쓰는 것입니다.",
        slug: "dual-write",
      },
      {
        term: "라우트 롤백",
        gloss: "옮긴 엔드포인트의 라우팅 규칙을 지워 그 요청을 다시 옛 시스템으로 보내는 것입니다.",
      },
    ],
    chapters: [
      {
        keyword: "빅뱅 재작성",
        title: "새 시스템으로 한 번에 갈아타기",
        scene: "bigbang",
        body: [
          "옛 시스템을 바꾸는 가장 단순한 계획은 새 시스템을 다 만든 뒤 하루에 전환하는 것입니다. Martin Fowler는 이 계획이 대부분 실패하는 것을 봤고, 중요한 시스템을 다시 쓰는 데는 오래 걸려 사용자가 새 기능을 기다릴 수 없다고 씁니다.",
          "이 시뮬레이션에서 요청 10건이 전환 직후 모두 새 시스템에 갔습니다. 새 시스템은 세금의 소수점을 버리고 있어 주문 조회 3건 중 2건의 합계가 옛 시스템과 달랐고, 새 주문 2건은 고객의 주문 수에 더해지지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "새 시스템의 버그가 모든 요청에 한꺼번에 닿고, 되돌리려면 전부를 되돌려야 합니다. 그렇다면 옛 시스템 앞에 요청을 나눠 보낼 자리를 두고 엔드포인트를 하나씩 옮기면 어떨까요? 이 자리가 **스트랭글러 퍼사드**입니다.",
        },
      },
      {
        keyword: "스트랭글러 퍼사드",
        title: "퍼사드 뒤에서 엔드포인트 하나씩 옮기기",
        scene: "facade",
        body: [
          "퍼사드는 옛 시스템으로 가는 요청을 가로채 엔드포인트마다 옛 시스템이나 새 시스템으로 보냅니다. 처음에는 거의 모두를 옛 시스템으로 보내고, 클라이언트는 이전이 진행 중인 것을 모릅니다. 페이지의 nginx.conf는 [리버스 프록시](reverse-proxy) 설정의 __map__ 한 줄로 엔드포인트 하나를 옮깁니다. 두 시스템이 함께 돌게 하는 이 구성을 Fowler는 **전환 아키텍처**라 부르고, 이전이 끝나면 없어질 코드라고 설명합니다.",
          "이 시뮬레이션에서 처음 10건은 모두 옛 시스템이 답했고, 카탈로그 조회를 옮긴 뒤 10건 중 4건을 새 시스템이 답했습니다. 기록한 로컬 실행(nginx 1.30.8)에서 같은 요청 1,000건 중 새 시스템이 답한 비율은 step 0부터 4까지 0%, 40%, 70%, 90%, 100%였고, 단계마다 실패는 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "다음 차례는 주문 조회입니다. 새 코드가 옛 코드와 같은 답을 내는지는 옮기기 전에 어떻게 알 수 있을까요? 같은 요청을 두 시스템에 보내 답을 견주면 어떨까요?",
        },
      },
      {
        keyword: "섀도 비교",
        title: "옮기기 전에 두 시스템의 답 견주기",
        scene: "shadow",
        body: [
          "**섀도 비교**는 같은 읽기 요청을 두 시스템에 보내 사용자에게는 옛 시스템의 답을 주고, 두 답이 다르면 기록합니다. 실제 트래픽의 사본을 쓰는 [다크 런치](dark-launch)의 한 방식입니다. GitHub의 Scientist는 옛 코드와 새 코드를 함께 돌려 결과를 비교하고 늘 옛 코드의 결과를 돌려줍니다. GitHub은 merge 구현을 다시 쓸 때 요청의 1%로 시작해 100%로 24시간 동안 불일치가 없음을 확인했습니다.",
          "이 시뮬레이션에서 주문 8건을 비교하자 5건의 합계가 달랐고, 사용자는 모두 옛 답을 받았습니다. 기록한 로컬 실행에서 주문 200건 중 100건이 달랐습니다(옛 시스템 11.41, 새 시스템 11.40). 새 시스템의 세금 반올림을 고친 뒤에는 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "Scientist의 README는 데이터를 바꾸지 않는 메서드를 감쌀 때만 안전하다고 적습니다. 쓰기는 이렇게 견줄 수 없습니다. 그렇다면 주문 쓰기를 새 시스템으로 옮기면, 같은 데이터베이스를 쓰는 옛 시스템에는 무슨 일이 생길까요?",
        },
      },
      {
        keyword: "공유 데이터베이스",
        title: "같은 데이터베이스에 두 시스템이 쓰는 문제",
        scene: "writes",
        body: [
          "이전하는 동안 두 시스템은 흔히 **공유 데이터베이스**를 씁니다. Microsoft는 두 시스템이 함께 쓰는 데이터 저장소를 어떻게 다룰지 정하라고 합니다. 이 예의 옛 시스템은 주문을 넣는 트랜잭션 안에서 고객의 order_count를 하나 늘리는데, 새 시스템은 주문만 넣습니다. 옛 코드에 숨어 있던 부수 효과가 빠진 것입니다.",
          "이 시뮬레이션에서 step 3의 새 주문 4건이 order_count에 더해지지 않았고, 아직 옛 시스템이 답하는 고객 조회가 틀린 주문 수를 보여 줬습니다. 기록한 로컬 실행에서 step 3이 끝나자 주문은 1,000건인데 order_count의 합은 800이었습니다. 저장소를 나눌 때는 Shopify처럼 옛 저장소와 새 저장소에 함께 쓰는 **이중 쓰기** 기간을 두고, 백필 뒤 두 쪽을 비교하기도 합니다.",
        ],
        note: {
          kind: "limit",
          text: "새 시스템을 고치는 동안에도 누락은 계속 쌓입니다. 그렇다면 주문 쓰기만 옛 시스템으로 다시 보내면 어떨까요?",
        },
      },
      {
        keyword: "라우트 롤백",
        title: "라우팅 한 줄로 되돌리기",
        scene: "rollback",
        body: [
          "퍼사드가 있으면 [롤백](rollback)은 배포가 아니라 라우팅 규칙 한 줄입니다. nginx는 설정을 다시 읽을 때 새 워커를 띄우고, 옛 워커는 처리 중인 요청을 끝낸 뒤 종료합니다. 이 시뮬레이션에서 step 2로 되돌린 뒤의 새 주문은 옛 시스템이 받았고, 누락은 2건에서 더 늘지 않았습니다.",
          "기록한 로컬 실행에서 2ms 간격의 요청 2,000건이 흐르는 동안 step 3을 step 2로 되돌리자 실패한 요청은 0건이었습니다. 새 주문은 되돌리기 전 118건이 새 시스템으로, 뒤 282건이 옛 시스템으로 갔습니다. 누락은 318건에서 멈췄습니다.",
        ],
        note: {
          kind: "cost",
          text: "라우트를 되돌려도 이미 쓴 데이터는 되돌아가지 않습니다. 빠진 order_count 318건은 따로 고쳐야 합니다. 그렇다면 모든 엔드포인트를 옮긴 뒤에는 무엇이 남을까요?",
        },
      },
      {
        keyword: "레거시 퇴역",
        title: "옛 시스템을 끄고 퍼사드 정리하기",
        scene: "done",
        body: [
          "모든 기능을 옮기고 옛 시스템에 기대는 곳이 없어지면 옛 시스템을 끕니다. Microsoft는 그 뒤 퍼사드를 없애고 클라이언트가 새 시스템을 직접 부르게 하거나, 옛 클라이언트를 위한 어댑터로 남길 수 있다고 설명합니다. 퍼사드가 단일 장애점이나 병목이 되지 않게 하라는 점도 적습니다.",
          "이 시뮬레이션에서 step 4의 요청 10건은 모두 새 시스템이 답했고 누락도 없었습니다. 기록한 로컬 실행에서 주문 수 갱신을 고친 새 시스템으로 step 4의 1,000건을 모두 새 시스템이 답했고, 앞서 생긴 누락 318건은 그대로였습니다. 스키마나 인터페이스 하나를 같은 방식으로 옮길 때는 [확장 후 축소](expand-contract)를 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Strangler facade",
        gloss:
          "A proxy in front of the legacy system that intercepts requests and sends each endpoint to the legacy or the new system.",
      },
      {
        term: "Transitional architecture",
        gloss:
          "Code and setup built so the legacy and new systems can coexist, removed once the migration is done.",
      },
      {
        term: "Shadow comparison",
        gloss:
          "Sending the same read request to both systems, giving the user the old answer and recording any difference.",
        slug: "dark-launch",
      },
      {
        term: "Shared database",
        gloss: "A database both the legacy and the new system read and write during the migration.",
      },
      {
        term: "Dual write",
        gloss: "Writing the same data to the old and the new store.",
        slug: "dual-write",
      },
      {
        term: "Route rollback",
        gloss:
          "Removing a moved endpoint's routing rule so its requests go back to the legacy system.",
      },
    ],
    chapters: [
      {
        keyword: "Big-bang rewrite",
        title: "Switch to the new system at once",
        scene: "bigbang",
        body: [
          "The simplest plan to replace a legacy system is to finish the new one and switch over in a day. Martin Fowler has seen this plan go down in flames most of the time, and writes that replacing a serious system takes so long that users can't wait for new features.",
          "In this simulation all 10 requests went to the new system right after the switch. The new system drops the fraction of the tax, so 2 of 3 order reads had a different total from the legacy system, and 2 new orders were never added to the customer's order count.",
        ],
        note: {
          kind: "limit",
          text: "A bug in the new system reaches every request at once, and going back means going back on everything. What if something in front of the legacy system split the requests, and endpoints moved one at a time? That something is the **strangler facade**.",
        },
      },
      {
        keyword: "Strangler facade",
        title: "Move one endpoint at a time behind a facade",
        scene: "facade",
        body: [
          "The facade intercepts requests to the legacy system and sends each endpoint to the legacy or the new system. At first nearly everything goes to the legacy system, and clients don't know a migration is in progress. The page's nginx.conf moves one endpoint with one line of a __map__ in a [reverse proxy](reverse-proxy) config. Fowler calls this setup that lets both systems coexist **transitional architecture**, code that goes away once the migration is done.",
          "In this simulation the legacy system answered the first 10 requests, and after the catalog reads moved, the new system answered 4 of the next 10. In the recorded local run (nginx 1.30.8), the new system answered 0%, 40%, 70%, 90% and 100% of the same 1,000 requests at steps 0 to 4, with 0 failures at every step.",
        ],
        note: {
          kind: "limit",
          text: "Order reads come next. How do you know, before moving them, that the new code gives the same answers as the old? What if both systems got the same requests and their answers were compared?",
        },
      },
      {
        keyword: "Shadow comparison",
        title: "Compare both systems' answers before moving",
        scene: "shadow",
        body: [
          "**Shadow comparison** sends the same read request to both systems, gives the user the legacy answer and records any difference. It is one form of [dark launch](dark-launch), using copies of real traffic. GitHub's Scientist runs the old and the new code together, compares their results and always returns the old one. Rewriting its merge implementation, GitHub started at 1% of requests and ran at 100% for 24 hours with no mismatches.",
          "In this simulation 5 of 8 compared orders had different totals, and users got the old answer every time. In the recorded local run 100 of 200 orders differed (11.41 from the legacy system, 11.40 from the new one). After fixing the new system's tax rounding there were 0.",
        ],
        note: {
          kind: "limit",
          text: "Scientist's README says it is only safe for methods that aren't changing data. Writes can't be compared this way. So what happens to the legacy system, on the same database, when order writes move to the new system?",
        },
      },
      {
        keyword: "Shared database",
        title: "Two systems writing to the same database",
        scene: "writes",
        body: [
          "During a migration both systems often use a **shared database**. Microsoft says to decide how to handle the data stores both systems use. In this example the legacy system adds one to the customer's order_count in the same transaction that inserts an order, and the new system only inserts the order. A side effect hidden in the old code went missing.",
          "In this simulation 4 new orders at step 3 were never added to order_count, and a customer read still answered by the legacy system showed the wrong count. In the recorded local run, after step 3 there were 1,000 orders and an order_count sum of 800. When splitting the store itself, teams such as Shopify keep a **dual write** period, writing to both the old and the new store, and compare the two after a backfill.",
        ],
        note: {
          kind: "limit",
          text: "The missed counts keep piling up while the new system is being fixed. What if only the order writes went back to the legacy system?",
        },
      },
      {
        keyword: "Route rollback",
        title: "Roll back with one routing line",
        scene: "rollback",
        body: [
          "With a facade, a [rollback](rollback) is one routing rule rather than a deployment. When nginx reloads its configuration it starts new workers, and the old workers finish their current requests before exiting. In this simulation new orders after the flip back to step 2 went to the legacy system, and the missed counts stopped at 2.",
          "In the recorded local run, flipping step 3 back to step 2 while 2,000 requests ran 2 ms apart failed 0 requests. 118 new orders went to the new system before the flip and 282 to the legacy one after. The missed counts stopped at 318.",
        ],
        note: {
          kind: "cost",
          text: "Moving the route back does not take back the data already written. The 318 missing order_count updates have to be repaired separately. Once every endpoint has moved, what is left?",
        },
      },
      {
        keyword: "Retiring the legacy system",
        title: "Turn off the legacy system and clean up the facade",
        scene: "done",
        body: [
          "Once every feature has moved and nothing depends on the legacy system, it is turned off. Microsoft explains that the facade is then removed so clients call the new system directly, or kept as an adapter for legacy clients. It also says to keep the facade from becoming a single point of failure or a bottleneck.",
          "In this simulation the new system answered all 10 requests at step 4 with nothing missed. In the recorded local run, with the order count fixed in the new system, it answered all 1,000 requests at step 4, and the 318 earlier missed counts were still there. To move a single schema or interface the same way, use [expand and contract](expand-contract).",
        ],
      },
    ],
  },
};
