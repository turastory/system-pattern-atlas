import type { SceneId } from "@/entities/pattern/catalog/blue-green/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/blue-green.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/blue-green에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, nginx 1.30.8, Go 1.26 앱 두 벌, PostgreSQL 17.12).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "제자리 배포",
        gloss: "지금 도는 서버에서 옛 버전을 멈추고 같은 자리에 새 버전을 띄우는 배포입니다.",
      },
      {
        term: "블루-그린 배포",
        gloss:
          "최대한 같은 운영 환경 두 벌을 두고, 새 버전을 쉬는 쪽에 올린 뒤 라우터가 트래픽을 한 번에 옮기는 배포입니다.",
      },
      {
        term: "연결 드레이닝",
        gloss:
          "트래픽에서 뺀 서버가 새 요청은 받지 않고, 이미 받은 요청을 끝낸 뒤에 내려가게 하는 일입니다.",
      },
      {
        term: "킵얼라이브 연결",
        gloss:
          "요청 하나가 끝나도 닫지 않고 다음 요청에 다시 쓰는 HTTP 연결입니다. 열려 있는 동안은 처음 연결한 서버로 갑니다.",
      },
      {
        term: "롤백",
        gloss: "문제가 생긴 새 버전 대신 직전 버전으로 되돌리는 일입니다.",
        slug: "rollback",
      },
      {
        term: "확장 후 축소",
        gloss:
          "옛 버전과 새 버전이 함께 쓸 수 있게 스키마를 먼저 넓히고, 옛 버전이 사라진 뒤에 줄이는 변경 방식입니다.",
        slug: "expand-contract",
      },
    ],
    chapters: [
      {
        keyword: "제자리 배포",
        title: "옛 버전을 멈추고 같은 자리에 새 버전 띄우기",
        scene: "inplace",
        body: [
          "가장 단순한 배포는 지금 도는 서버에서 옛 버전을 멈추고 새 버전을 띄우는 것입니다. AWS는 추가 자원을 준비하는 비용 때문에 전통적인 데이터 센터에서는 같은 자원에 다시 배포했다고 설명합니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. nginx 뒤 앱 하나에 초당 200건을 보내는 동안 blue 컨테이너를 멈추고 같은 IP로 green 컨테이너를 띄웠습니다. 요청 2,000건 중 11건이 502로 실패했고, 실패한 요청은 3,890ms에서 4,110ms 사이에 보낸 것이었습니다. 이 앱은 바로 뜨는 Go 바이너리라 틈이 짧았고, 뜨는 데 오래 걸리는 앱이면 그만큼 길어집니다.",
        ],
        note: {
          kind: "limit",
          text: "새 버전이 뜨기 전까지는 요청을 받을 곳이 없습니다. 되돌릴 때도 옛 버전을 다시 배포해야 해서 시간이 걸립니다. 새 버전을 옆에 미리 띄워 두고 트래픽만 옮기면 어떨까요? 이것이 **블루-그린 배포**입니다.",
        },
      },
      {
        keyword: "블루-그린 배포",
        title: "두 환경을 띄워 두고 라우터만 바꾸기",
        scene: "switch",
        body: [
          "**블루-그린 배포**는 최대한 같은 운영 환경 두 벌을 둡니다. 한쪽만 트래픽을 받고, 쉬는 쪽에 새 버전을 올려 확인한 뒤 라우터를 바꿔 모든 요청을 그쪽으로 보냅니다. Martin Fowler는 이 이름이 Daniel Terhorst-North와 Jez Humble에게서 나왔다고 적었습니다. 바꾸기 전에 green이 요청을 받을 수 있는지 [헬스 체크](health-check)로 확인합니다.",
          "이 실행의 라우터는 nginx입니다. map 한 줄을 green으로 바꾸고 reload하면 nginx는 새 워커 프로세스를 띄우고, 옛 워커는 받은 요청을 끝낸 뒤 내려갑니다. 초당 200건을 보내며 4,001ms에 바꾸자 2,000건 중 실패는 0건이었습니다. 바꾼 뒤에 보낸 요청 중 8건은 아직 blue가 답했고, p99는 바꾸기 전 17.8ms, 바꾸는 동안 20.6ms였습니다. 클라이언트가 킵얼라이브 연결을 쓸 때도 실패는 0건이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "바꾸는 동안 운영 환경 두 벌이 함께 돕니다. AWS는 추가 자원을 준비하는 비용과 수고 때문에 이 방식이 전통적인 데이터 센터에서는 흔하지 않았다고 적었습니다. 그렇다면 blue는 언제 꺼도 될까요?",
        },
      },
      {
        keyword: "연결 드레이닝",
        title: "옛 환경이 하던 요청을 끝내고 내려가기",
        scene: "inflight",
        body: [
          "라우터를 바꾼 순간에도 blue에서는 그 전에 받은 요청이 돌고 있습니다. 3초 걸리는 요청 20개를 2.5초에 보내고, 3초에 green으로 바꾼 뒤, 3.5초에 blue를 멈췄습니다. blue 프로세스를 바로 끝내자 20개 모두 약 1,015ms 만에 502로 실패했습니다.",
          "같은 순간에 blue가 **연결 드레이닝**을 하게 하자 20개 모두 약 3,008ms 뒤 성공했습니다. 이 페이지의 Go 서버는 http.Server.Shutdown으로 리스너와 쉬는 연결을 먼저 닫고, 진행 중인 요청이 끝날 때까지 기다립니다. AWS Application Load Balancer는 등록 해제한 대상을 draining 상태로 두고 기본 300초를 기다리며, 그 전에 대상이 연결을 끊으면 클라이언트는 500번대 오류를 받습니다.",
        ],
        note: {
          kind: "limit",
          text: "nginx reload는 새 요청을 바로 green으로 보냈습니다. DNS 레코드를 바꾸는 방식이라면 이미 연결된 클라이언트는 어디로 갈까요?",
        },
      },
      {
        keyword: "킵얼라이브 연결",
        title: "새 주소로 바꿔도 열린 연결은 옛 환경에 남는 문제",
        scene: "alias",
        body: [
          "이번에는 클라이언트가 앱에 바로 연결하고, 새 연결을 맺을 때마다 주소를 고르게 했습니다. DNS 레코드 변경을 흉내 낸 것으로, 실제 DNS의 TTL과 캐시는 재현하지 않았습니다. 3초부터 새 연결은 green 주소로 갔습니다.",
          "이 실행에서 요청마다 새 연결을 맺으면 3초 뒤 blue가 답한 요청은 0건이었습니다. **킵얼라이브 연결**을 다시 쓰는 클라이언트는 3.5초에서 8초 사이 요청의 71.6%가 계속 blue로 갔고, blue가 8초에 드레인을 시작해 쉬는 연결을 닫을 때까지 이어졌습니다. 실패는 두 경우 모두 0건이었습니다. AWS도 DNS로 전환하면 TTL과 DNS를 오래 캐시하는 클라이언트 때문에 일부 세션이 옛 환경에 묶여 있을 수 있다고 적습니다. TTL은 [DNS 장애 조치](dns-failover)에서도 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "옛 환경은 드레인할 때까지 트래픽을 받을 수 있게 남아 있어야 합니다. 남겨 둔 김에, 새 버전에 문제가 생기면 그쪽으로 되돌릴 수 있을까요?",
        },
      },
      {
        keyword: "롤백",
        title: "트래픽만 되돌려 롤백하기",
        scene: "rollback",
        body: [
          "blue가 그대로 남아 있으므로 **롤백**은 라우터를 다시 blue로 바꾸는 일입니다. AWS는 이것을 블루-그린 배포의 핵심 이점으로 꼽고, Fowler는 빠르게 롤백하는 방법이라고 적습니다. Argo Rollouts는 전환 뒤 분석(postPromotionAnalysis)이 실패하면 트래픽을 이전 버전으로 되돌립니다.",
          "초당 200건을 보내며 2초에 green으로, 5초에 blue로 바꿨습니다. 1,600건 중 실패는 0건이었고, 되돌린 뒤 14.8ms 만에 보낸 요청부터 blue가 답했습니다. 되돌린 뒤 보낸 요청 중 5건은 아직 green이 답했습니다. 전환 전에 일부 트래픽만 green에 보내 보는 방법은 [카나리 배포](canary-release)입니다.",
        ],
        note: {
          kind: "limit",
          text: "되돌리기는 blue가 지금 DB를 읽을 수 있을 때만 됩니다. green을 위한 마이그레이션이 blue가 읽던 열을 바꿔 버리면 어떻게 될까요?",
        },
      },
      {
        keyword: "확장 후 축소",
        title: "두 버전이 함께 읽는 스키마로 바꾸기",
        scene: "schema",
        body: [
          "blue와 green은 같은 PostgreSQL을 씁니다. green이 기대하는 대로 2초에 users.name 열을 full_name으로 바꾸자, 아직 트래픽을 받던 blue는 2초에서 4초 사이 요청 201건 중 200건에 500을 냈습니다. 4초에 green으로 바꾼 뒤에는 300건 중 4건만 실패했지만, 7초에 blue로 되돌리자 299건 중 296건이 다시 실패했습니다.",
          "full_name 열을 더하고 name을 복사하는 마이그레이션으로 바꾸자 모든 구간에서 실패가 0건이었습니다. Fowler는 스키마 변경을 앱 배포와 분리하고, 옛 버전과 새 버전을 모두 지원하는 스키마를 먼저 배포하라고 합니다. AWS도 앱 배포 전의 스키마 변경은 더하는 변경으로 하고, 지우는 변경은 옛 버전이 필요 없어진 뒤로 미루라고 합니다. 이렇게 넓혔다가 나중에 줄이는 방식이 **확장 후 축소**입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "In-place deployment",
        gloss:
          "A deployment that stops the old version on the servers already running and starts the new one in the same place.",
      },
      {
        term: "Blue-green deployment",
        gloss:
          "Two production environments as identical as possible: the new version goes to the idle one, and the router moves all traffic at once.",
      },
      {
        term: "Connection draining",
        gloss:
          "Letting a server taken out of traffic refuse new requests and finish the ones it already has before it stops.",
      },
      {
        term: "Keep-alive connection",
        gloss:
          "An HTTP connection kept open after a request and reused for the next one. While it stays open it reaches the server it first connected to.",
      },
      {
        term: "Rollback",
        gloss: "Going back to the previous version instead of a new version that has a problem.",
        slug: "rollback",
      },
      {
        term: "Expand and Contract",
        gloss:
          "A way to change a schema so old and new versions can both use it: widen it first, narrow it after the old version is gone.",
        slug: "expand-contract",
      },
    ],
    chapters: [
      {
        keyword: "In-place deployment",
        title: "Stop the old version and start the new one in its place",
        scene: "inplace",
        body: [
          "The simplest deployment stops the old version on the servers already running and starts the new one. AWS explains that traditional data centers redeployed on the same resources because provisioning more cost too much.",
          "This scene is a local run recorded on one machine. While one app behind nginx took 200 requests per second, the blue container was stopped and a green container started on the same IP. Of 2,000 requests, 11 failed with 502, all sent between 3,890 ms and 4,110 ms. This app is a Go binary that starts at once, so the gap was short; an app that takes longer to start leaves a longer gap.",
        ],
        note: {
          kind: "limit",
          text: "Until the new version is up, nothing can take requests. Going back also means redeploying the old version, which takes time. What if the new version were already running beside the old one, and only the traffic moved? That is **blue-green deployment**.",
        },
      },
      {
        keyword: "Blue-green deployment",
        title: "Keep two environments and switch only the router",
        scene: "switch",
        body: [
          "**Blue-green deployment** keeps two production environments as identical as possible. Only one is live; the new version goes to the idle one, is checked there, and then the router is switched so all requests go to it. Martin Fowler writes that the name came from Daniel Terhorst-North and Jez Humble. Before switching, a [health check](health-check) confirms green can take requests.",
          "The router in this run is nginx. Changing one map line to green and reloading makes nginx start new worker processes, while the old workers finish the requests they have and exit. Switching at 4,001 ms under 200 requests per second, 0 of 2,000 requests failed. Blue still answered 8 requests sent after the switch, and p99 was 17.8 ms before and 20.6 ms during the switch. With clients on keep-alive connections, 0 failed too.",
        ],
        note: {
          kind: "cost",
          text: "Two production environments run during the switch. AWS writes that the cost and effort of provisioning additional resources made this uncommon in traditional data centers. When can blue be turned off, then?",
        },
      },
      {
        keyword: "Connection draining",
        title: "Let the old environment finish its requests before it goes",
        scene: "inflight",
        body: [
          "When the router switches, blue is still running the requests it got before. Twenty requests of 3 s were sent at 2.5 s, the router switched to green at 3 s, and blue was stopped at 3.5 s. When the blue process exited at once, all 20 failed with 502 after about 1,015 ms.",
          "When blue did **connection draining** at the same moment instead, all 20 succeeded after about 3,008 ms. This page's Go server uses http.Server.Shutdown, which closes the listener and idle connections first and then waits for active requests. AWS Application Load Balancer puts a deregistering target in the draining state and waits 300 seconds by default; if the target closes the connection before that, the client gets a 500-level error.",
        ],
        note: {
          kind: "limit",
          text: "The nginx reload sent new requests to green at once. With a switch that changes a DNS record, where do clients that are already connected go?",
        },
      },
      {
        keyword: "Keep-alive connection",
        title: "Open connections stay on the old environment after the address changes",
        scene: "alias",
        body: [
          "This time clients connected to the app directly and picked the address each time they opened a new connection. This stands in for a DNS record change and does not reproduce real DNS TTLs or caching. From 3 s, new connections went to green's address.",
          "In this run, with a new connection per request, blue answered 0 requests after 3 s. Clients reusing **keep-alive connections** kept sending 71.6% of requests between 3.5 s and 8 s to blue, until blue started draining at 8 s and closed its idle connections. Nothing failed in either case. AWS also writes that with a DNS switch, TTLs and clients that cache DNS aggressively can keep some sessions tied to the previous environment. [DNS failover](dns-failover) covers TTLs too.",
        ],
        note: {
          kind: "limit",
          text: "The old environment has to stay up, taking traffic, until it drains. Since it is still there, can traffic go back to it when the new version has a problem?",
        },
      },
      {
        keyword: "Rollback",
        title: "Roll back by moving the traffic back",
        scene: "rollback",
        body: [
          "Blue is still running, so a **rollback** is switching the router back to blue. AWS names this as a key benefit of blue-green deployment, and Fowler calls it a rapid way to roll back. Argo Rollouts switches traffic back to the previous version when the analysis after the switch (postPromotionAnalysis) fails.",
          "Under 200 requests per second, the router switched to green at 2 s and back to blue at 5 s. Of 1,600 requests 0 failed, and blue answered from requests sent 14.8 ms after going back. Green still answered 5 requests sent after going back. Sending only part of the traffic to green before the full switch is a [canary release](canary-release).",
        ],
        note: {
          kind: "limit",
          text: "Going back works only while blue can read the database as it is now. What happens when green's migration changes a column blue reads?",
        },
      },
      {
        keyword: "Expand and Contract",
        title: "Change the schema to one both versions can read",
        scene: "schema",
        body: [
          "Blue and green share one PostgreSQL. When users.name was renamed to full_name at 2 s, as green expects, blue, still live, answered 200 of 201 requests between 2 s and 4 s with 500. After the switch to green at 4 s only 4 of 300 failed, but going back to blue at 7 s failed 296 of 299 again.",
          "With a migration that added full_name and copied name into it, nothing failed in any phase. Fowler advises separating schema changes from application upgrades and first deploying a schema that supports both the old and new versions. AWS likewise makes schema changes before the code deployment additive and leaves deletions until the old version is no longer needed. Widening first and narrowing later is **Expand and Contract**.",
        ],
      },
    ],
  },
};
