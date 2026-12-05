import type { SceneId } from "@/entities/pattern/catalog/cell-based-architecture/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cell-based-architecture.tsv (guide.ts와 같은 주장만 씁니다)
// 독 요청과 배포 장면은 research/verify/cell-based-architecture에서 Envoy 1.36.4로 기록한 실행을,
// 라우터 장면은 snippets/cell-based-architecture/cellRouter.ts의 결과를 그립니다.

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
        term: "장애 영향 범위",
        gloss: "한 장애나 변경이 닿는 고객과 리소스의 범위입니다. blast radius라고도 부릅니다.",
      },
      {
        term: "셀",
        gloss:
          "다른 셀과 상태를 나누지 않고 전체 요청 중 일부만 처리하는, 워크로드의 독립된 복제본입니다.",
      },
      {
        term: "셀 라우터",
        gloss: "파티션 키를 보고 요청을 맞는 셀로 보내는 일만 하는 얇은 층입니다.",
      },
      {
        term: "파티션 키",
        gloss: "요청을 셀로 나누는 기준 값입니다. 고객 ID나 리소스 ID처럼 요청에서 바로 얻습니다.",
      },
      {
        term: "셀 단위 배포",
        gloss:
          "변경을 한 셀이나 몇 셀씩 차례로 배포하고, 실패 신호가 보이면 롤백해 영향받는 고객을 줄이는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "장애 영향 범위",
        title: "모든 고객이 한 플릿을 함께 쓰기",
        scene: "shared",
        body: [
          "보통의 서비스는 모든 고객의 요청을 한 벌의 인프라가 받습니다. AWS Well-Architected 문서는 이런 구성에서 장애나 변경이 일어나면 고객 100%가 영향을 받는다고 설명합니다. 한 장애가 닿는 고객과 리소스의 범위를 **장애 영향 범위**라고 부릅니다.",
          "AWS Builders' Library는 모든 작업자가 모든 일을 받으면 특정 요청이 첫 작업자를 쓰러뜨리고 남은 작업자로 번질 수 있다고 설명합니다. 독 요청이 버그를 일으키면 호출자가 같은 요청을 인스턴스마다 되풀이해 모두 쓰러뜨리는 [연쇄 장애](cascading-failure)가 생깁니다.",
          "이 장면은 Envoy 1.36.4 뒤의 호스트 6개를 테넌트 12개가 함께 쓰는 기록입니다. 호스트는 모두 한 컨테이너 안의 프로세스입니다. t07이 0.5초마다 받은 호스트를 죽이는 요청을 보내고, Envoy는 실패한 요청을 다른 호스트에 두 번까지 재시도합니다. 죽은 호스트는 3초 뒤 다시 뜹니다. 8초 동안 호스트가 14번 죽었고, 테넌트 12개 모두 실패를 겪어 요청 480건 중 242건이 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "모든 고객이 같은 호스트를 쓰면 한 고객의 요청이 모두를 쓰러뜨립니다. 그렇다면 고객을 나눠 서로 다른 복제본에 두면 어떨까요?",
        },
      },
      {
        keyword: "셀",
        title: "셀로 나눠 장애 가두기",
        scene: "cells",
        body: [
          "셀 기반 아키텍처는 워크로드를 독립된 복제본 여러 개로 나눕니다. 각 복제본이 **셀**이고, 셀은 다른 셀과 상태를 나누지 않으며 전체 요청 중 일부만 처리합니다. AWS는 셀 10개가 요청 100개를 나눠 받으면 한 셀의 장애가 요청 90%에 닿지 않는다고 설명합니다. 이 구조는 배의 격벽에서 온 생각으로, [벌크헤드](bulkhead)를 서비스 전체 스택 규모로 적용한 것입니다.",
          "같은 독 요청을 셀 3개에 보낸 기록입니다. t01부터 t04는 cell-1, t05부터 t08은 cell-2, t09부터 t12는 cell-3으로 갑니다. 셀은 같은 컨테이너 안의 프로세스 2개씩이고 별도 인프라가 아닙니다. Envoy의 재시도는 라우트가 고른 셀 안에서만 돌아, cell-2의 호스트 2개만 6번 죽었습니다. 영향받은 테넌트는 cell-2의 4개였고 실패는 152건이었습니다. cell-1과 cell-3의 요청은 모두 성공했습니다.",
        ],
        note: {
          kind: "cost",
          text: "요청마다 어느 셀로 보낼지 정하는 층이 새로 필요합니다. 이 층은 모든 셀이 함께 쓰는데, 어떻게 만들어야 할까요?",
        },
      },
      {
        keyword: "셀 라우터",
        title: "파티션 키로 셀 찾기",
        scene: "router",
        body: [
          "**셀 라우터**는 요청을 맞는 셀로 보내는 일만 하는 가장 얇은 층입니다. 셀이 함께 쓰는 공유 구성 요소라 셀처럼 나눌 수 없으므로, AWS는 단순하고 수평 확장 가능하게 두고 복잡한 비즈니스 로직을 피하라고 권합니다. 한 셀에 닿지 못해도 다른 셀의 요청은 그대로 처리해야 합니다. 이 항목의 Envoy 설정은 x-tenant 헤더의 정규식으로 테넌트를 셀에 매핑합니다.",
          "라우터는 **파티션 키**로 셀을 고릅니다. 파티션 키는 고객 ID나 리소스 ID처럼 대부분의 API 호출에서 바로 얻을 수 있는 값이어야 합니다. 키의 해시를 셀 수로 나눈 나머지를 쓰는 모듈로 매핑은 셀 수만 알면 되지만, 셀 수가 바뀌면 키가 대거 옮겨집니다. 키마다 셀을 적어 두는 전체 매핑은 키를 옮기지 않지만, 라우터가 매핑 테이블에 의존합니다.",
          "이 장면은 이 항목의 cellRouter.ts로 테넌트 12개를 셀 3개에 나눈 뒤 cell-4를 더한 결과입니다. 이 시뮬레이션에서 모듈로 매핑은 테넌트 12개 중 11개를 옮겼고, 매핑 테이블은 기존 테넌트를 그대로 두고 새 테넌트 4개를 cell-4에 넣었습니다.",
        ],
        note: {
          kind: "cost",
          text: "매핑 테이블은 모든 요청이 읽는 의존성이 되고, 한 셀에 들어가지 않는 큰 고객은 키를 더 잘게 나눠야 합니다. 셀이 독립적이어도 같은 변경을 모든 셀에 한 번에 배포하면 어떻게 될까요?",
        },
      },
      {
        keyword: "셀 단위 배포",
        title: "한 셀씩 배포하기",
        scene: "deploy",
        body: [
          "셀의 장애 격리는 고객 트래픽뿐 아니라 배포에도 적용됩니다. AWS는 한 셀이나 몇 셀씩 차례로 배포하고, 실패 신호가 보이면 롤백해 영향받는 고객 수를 줄이라고 설명합니다(**셀 단위 배포**). [잘못된 설정 배포](bad-config-push)가 한 번에 전체로 퍼지지 않습니다.",
          "이 장면은 모든 /work에 500을 돌려주는 잘못된 버전을 배포한 기록입니다. 셀은 한 컨테이너 안의 프로세스 묶음이고, 배포는 호스트에 버전을 바꾸는 제어 요청을 보내 흉내 냈습니다. 배포 스크립트는 셀에 배포한 뒤 2초를 기다리고, 그동안 Envoy의 upstream_rq_5xx가 늘었으면 롤백하고 멈춥니다. 모든 셀에 한 번에 배포하자 2.03초 뒤 롤백할 때까지 테넌트 12개 모두에서 118건이 실패했습니다. cell-1부터 배포하자 cell-1의 테넌트 4개에서만 39건이 실패했고, cell-2와 cell-3에는 잘못된 버전이 닿지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "셀 수만큼 배포가 길어지고 셀마다 자동화가 필요합니다. 같은 셀의 고객은 여전히 운명을 함께하므로, 고객마다 다른 노드 조합을 주는 [셔플 샤딩](shuffle-sharding)이 영향 범위를 더 줄입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Blast radius",
        gloss: "The customers and resources that one failure or change reaches.",
      },
      {
        term: "Cell",
        gloss:
          "An isolated instance of a workload that does not share state with other cells and handles a subset of all requests.",
      },
      {
        term: "Cell router",
        gloss:
          "The thin layer whose only job is to send each request to the right cell by its partition key.",
      },
      {
        term: "Partition key",
        gloss:
          "The value that divides requests among cells, taken straight from the request, such as a customer ID or a resource ID.",
      },
      {
        term: "Cell-by-cell deployment",
        gloss:
          "Deploying a change to one cell or a few cells at a time and rolling back on signs of failure, to limit the customers exposed.",
      },
    ],
    chapters: [
      {
        keyword: "Blast radius",
        title: "Every customer shares one fleet",
        scene: "shared",
        body: [
          "A typical service serves every customer's requests from one set of infrastructure. AWS Well-Architected guidance says that in this setup a failure or a change impacts 100% of customers. The customers and resources one failure reaches are its **blast radius**.",
          "The AWS Builders' Library explains that when every worker takes all the work, a particular request can take down the first worker and then cascade through the remaining ones. When a poison request triggers a bug, callers repeat it against every instance and take them all down: a [cascading failure](cascading-failure).",
          "This scene records twelve tenants sharing six hosts behind Envoy 1.36.4. The hosts are all processes in one container. t07 sends a request that kills the host that takes it every 0.5 s, and Envoy retries a failed request on other hosts up to twice. A dead host comes back after 3 s. In 8 s hosts died 14 times, every one of the twelve tenants saw failures, and 242 of 480 requests failed.",
        ],
        note: {
          kind: "limit",
          text: "When every customer uses the same hosts, one customer's request takes everyone down. So why not split customers across separate copies?",
        },
      },
      {
        keyword: "Cell",
        title: "Contain failures in cells",
        scene: "cells",
        body: [
          "A cell-based architecture splits a workload into several isolated instances. Each instance is a **cell**: it does not share state with other cells and handles a subset of all requests. AWS says that if a workload uses 10 cells to serve 100 requests, a failure in one cell leaves 90% of the requests unaffected. The idea comes from a ship's bulkheads and applies the [bulkhead](bulkhead) at the scale of a full service stack.",
          "This run sends the same poison request to three cells. t01 to t04 go to cell-1, t05 to t08 to cell-2, and t09 to t12 to cell-3. Each cell is a pair of processes in the same container, not separate infrastructure. Envoy's retries stay inside the cell the route picked, so only cell-2's two hosts died, 6 times. The tenants affected were cell-2's four, with 152 failures. Every request in cell-1 and cell-3 succeeded.",
        ],
        note: {
          kind: "cost",
          text: "A new layer has to decide which cell each request goes to. Every cell shares it, so how should it be built?",
        },
      },
      {
        keyword: "Cell router",
        title: "Find the cell by the partition key",
        scene: "router",
        body: [
          "The **cell router** is the thinnest possible layer, whose only job is to route requests to the right cell. It is a component the cells share and cannot be compartmentalized like them, so AWS recommends keeping it simple and horizontally scalable, without complex business logic. It must keep serving the other cells when one cell is unreachable. This entry's Envoy config maps tenants to cells with regular expressions on the x-tenant header.",
          "The router picks a cell by the **partition key**. It should be a value easily accessible in most API calls, such as a customer ID or a resource ID. Naive modulo mapping takes a hash of the key modulo the number of cells and needs only the cell count, but changing the number of cells moves keys en masse. Full mapping writes down a cell for every key and moves none, but makes the router depend on the mapping table.",
          "This scene is the result of this entry's cellRouter.ts placing twelve tenants in three cells and then adding cell-4. In this simulation modulo mapping moved 11 of the 12 tenants, while the mapping table left every existing tenant in place and put the four new tenants in cell-4.",
        ],
        note: {
          kind: "cost",
          text: "The mapping table becomes a dependency every request reads, and a large customer that does not fit one cell needs a finer key. Even with independent cells, what happens when the same change goes to every cell at once?",
        },
      },
      {
        keyword: "Cell-by-cell deployment",
        title: "Deploy one cell at a time",
        scene: "deploy",
        body: [
          "The fault isolation of cells applies to deployments as well as to customer traffic. AWS describes deploying in waves, one cell or a set of cells at a time, and rolling back on any sign of failure to reduce the number of customers exposed (**cell-by-cell deployment**). A [bad configuration push](bad-config-push) does not spread everywhere at once.",
          "This scene records a bad version that answers every /work with 500. The cells are groups of processes in one container, and a deployment is emulated by a control request that switches the hosts' version. The deploy script waits 2 s after deploying to a wave and rolls back and halts if Envoy's upstream_rq_5xx rose meanwhile. Deploying to every cell at once, 118 requests failed across all twelve tenants until the rollback 2.03 s later. Deploying to cell-1 first, 39 failed, only for cell-1's four tenants, and the bad version never reached cell-2 or cell-3.",
        ],
        note: {
          kind: "cost",
          text: "Deployments take longer with every cell, and each cell needs automation. Customers in the same cell still share their fate, and [shuffle sharding](shuffle-sharding), which gives each customer a different combination of nodes, narrows the blast radius further.",
        },
      },
    ],
  },
};
