import type { SceneId } from "@/entities/pattern/catalog/service-discovery/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/service-discovery.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/service-discovery에서 Consul 1.22, Unbound 1.26, Go 1.26으로
// 기록한 로컬 실행을 다시 그립니다.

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
        term: "고정 주소 목록",
        gloss: "호출할 인스턴스의 주소를 설정에 적어 두고 배포할 때만 바꾸는 방식입니다.",
      },
      {
        term: "서비스 레지스트리",
        gloss:
          "인스턴스가 자기 주소를 등록하고, 클라이언트가 지금 살아 있는 인스턴스 목록을 묻는 저장소입니다. Consul과 Eureka가 그 예입니다.",
      },
      {
        term: "DNS 기반 디스커버리",
        gloss: "레지스트리의 인스턴스 목록을 DNS 응답으로 받아 쓰는 방식입니다.",
      },
      {
        term: "블로킹 쿼리",
        gloss:
          "Consul의 롱 폴링입니다. 마지막으로 본 인덱스를 보내면 목록이 바뀌거나 대기 시간이 끝날 때까지 응답을 미룹니다.",
      },
      {
        term: "클라이언트 측 디스커버리",
        gloss:
          "클라이언트가 레지스트리를 직접 묻고 인스턴스를 골라 보내는 방식입니다. 라우터나 로드 밸런서가 대신 고르면 서버 측 디스커버리입니다.",
      },
      {
        term: "헬스 체크",
        gloss: "정해진 간격으로 인스턴스에 요청을 보내 정상인지 확인하는 검사입니다.",
        slug: "health-check",
      },
      {
        term: "등록 해제",
        gloss: "인스턴스를 끄기 전에 레지스트리에서 먼저 빼서 새 요청이 오지 않게 하는 단계입니다.",
      },
    ],
    chapters: [
      {
        keyword: "고정 주소 목록",
        title: "주소를 설정에 적어 두기",
        scene: "static",
        body: [
          "가장 단순한 방법은 클라이언트 설정에 인스턴스 주소를 적어 두는 것입니다(**고정 주소 목록**). Envoy도 클러스터의 주소를 설정에 직접 적는 Static 타입을 둡니다.",
          "이 장면은 한 Docker VM 위 컨테이너로 만든 로컬 실행입니다. Go 클라이언트가 고정 목록 a, b에 초당 20건을 번갈아 보냅니다. 0초에 b의 프로세스를 죽이고 0.21초에 c를 띄웠지만, 목록이 그대로라 b로 간 75건이 모두 실패했고 c는 한 건도 받지 못했습니다.",
        ],
        note: {
          kind: "limit",
          text: "인스턴스가 바뀌어도 클라이언트는 모릅니다. 그렇다면 인스턴스가 자기 주소를 한곳에 등록하고, 클라이언트는 그곳에 물으면 어떨까요?",
        },
      },
      {
        keyword: "DNS 기반 디스커버리",
        title: "레지스트리를 DNS로 묻기",
        scene: "dns",
        body: [
          "Consul은 인스턴스가 등록한 서비스를 보관하고(**서비스 레지스트리**), web.service.consul 같은 이름의 DNS 질의에 헬스 체크를 통과한 인스턴스만 답합니다(**DNS 기반 디스커버리**). 서비스 응답의 TTL은 기본값이 0이고, 이 실행에서는 5초로 두고 Unbound를 캐시로 앞에 세웠습니다.",
          "0초에 b를 등록 해제하고 바로 죽인 뒤 c를 등록했습니다. Consul DNS는 0.17초에 b를 뺐지만, 리졸버는 캐시한 a, b를 계속 줬고 클라이언트 목록은 1.69초에야 a, c로 바뀌었습니다. 그동안 b로 간 15건이 실패했습니다. 캐시가 방금 채워졌다면 이 시간은 TTL 5초까지 늘어납니다.",
        ],
        note: {
          kind: "cost",
          text: "DNS는 어디서나 쓸 수 있지만, 빠진 인스턴스를 캐시가 TTL 동안 돌려줍니다. 목록이 바뀌는 순간 클라이언트가 알 수는 없을까요?",
        },
      },
      {
        keyword: "블로킹 쿼리",
        title: "레지스트리 변경을 바로 받기",
        scene: "watch",
        body: [
          "Consul의 **블로킹 쿼리**는 마지막으로 받은 X-Consul-Index를 index로 보내면, 상태가 바뀌거나 wait 시간이 끝날 때까지 응답을 미룹니다. 클라이언트가 레지스트리를 직접 묻고 인스턴스를 고르는 이 방식을 microservices.io는 **클라이언트 측 디스커버리**라고 부릅니다.",
          "같은 등록 해제를 블로킹 쿼리로 지켜보자 클라이언트 목록이 0.04초에 a만 남았고, c는 첫 헬스 체크를 통과한 0.55초에 들어왔습니다. 실패한 요청은 0건이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "microservices.io는 이 방식이 클라이언트를 레지스트리에 묶고, 언어와 프레임워크마다 디스커버리 로직을 만들어야 한다고 설명합니다. 그리고 등록 해제 없이 죽은 인스턴스는 레지스트리도 모릅니다.",
        },
      },
      {
        keyword: "헬스 체크",
        title: "죽은 인스턴스를 헬스 체크로 빼기",
        scene: "crash",
        body: [
          "Consul의 HTTP **헬스 체크**는 2xx 응답을 정상으로, 429는 경고로, 나머지는 실패로 봅니다. failures_before_critical의 기본값은 0이라 첫 실패에 바로 critical이 되고, critical인 인스턴스는 passing 목록과 DNS 응답에서 빠집니다.",
          "이 실행은 b를 등록 해제 없이 죽였습니다. 1초 간격 검사가 실패를 알아챈 뒤 클라이언트 목록은 0.72초에 a만 남았고, 그 사이 b로 간 6건이 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "검사 간격만큼은 죽은 인스턴스로 요청이 갑니다. 인스턴스를 끄는 쪽이 우리라면, 끄기 전에 목록에서 먼저 빼면 어떨까요?",
        },
      },
      {
        keyword: "등록 해제",
        title: "목록에서 먼저 빼고 끄기",
        scene: "drain",
        body: [
          "Eureka 클라이언트는 종료할 때 서버에 cancel 요청을 보내 레지스트리에서 빠집니다(**등록 해제**). Kubernetes의 EndpointSlice는 파드가 삭제되기 시작하면 terminating 조건을 켜고, ready는 serving이면서 terminating이 아닐 때만 참입니다.",
          "b를 먼저 등록 해제하자 클라이언트 목록은 0.04초에 a만 남았고, 2.14초에 b를 죽였을 때는 b로 가는 요청이 없었습니다. 실패한 요청은 0건이었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Static address list",
        gloss:
          "Writing the instances' addresses into the client's configuration and changing them only on deploy.",
      },
      {
        term: "Service registry",
        gloss:
          "A store where instances register their addresses and clients ask for the instances that are alive now, such as Consul or Eureka.",
      },
      {
        term: "DNS-based discovery",
        gloss: "Getting the registry's instance list as DNS answers.",
      },
      {
        term: "Blocking query",
        gloss:
          "Consul's long polling: send the last index you saw, and the answer waits until the list changes or the wait time ends.",
      },
      {
        term: "Client-side discovery",
        gloss:
          "The client asks the registry itself and picks an instance. When a router or load balancer picks instead, it is server-side discovery.",
      },
      {
        term: "Health check",
        gloss:
          "A check that sends a request to an instance at a set interval to see whether it is healthy.",
        slug: "health-check",
      },
      {
        term: "Deregistration",
        gloss:
          "Taking an instance out of the registry before stopping it, so no new requests reach it.",
      },
    ],
    chapters: [
      {
        keyword: "Static address list",
        title: "Write the addresses into the config",
        scene: "static",
        body: [
          "The simplest way is to write the instances' addresses into the client's configuration (a **static address list**). Envoy also has a Static cluster type whose configuration names the addresses directly.",
          "This scene is a local run, built from containers on one Docker VM. A Go client alternates 20 requests a second over the fixed list a, b. b's process was killed at 0 s and c started at 0.21 s, but the list never changed: all 75 requests to b failed and c got none.",
        ],
        note: {
          kind: "limit",
          text: "Instances change and the client never knows. So what if instances register their addresses in one place and clients ask there?",
        },
      },
      {
        keyword: "DNS-based discovery",
        title: "Ask the registry through DNS",
        scene: "dns",
        body: [
          "Consul keeps the services instances register (a **service registry**) and answers DNS queries for names such as web.service.consul with only the instances that pass their health checks (**DNS-based discovery**). The TTL on service answers defaults to 0; this run set it to 5 s, with Unbound caching in front.",
          "At 0 s b was deregistered and killed right away, and c registered. Consul DNS dropped b at 0.17 s, but the resolver kept returning its cached a, b, and the client's list changed to a, c only at 1.69 s. 15 requests to b failed in between. Had the cache just been filled, this would stretch to the 5 s TTL.",
        ],
        note: {
          kind: "cost",
          text: "DNS works everywhere, but caches keep returning a removed instance for the TTL. Could the client learn of the change the moment the list changes?",
        },
      },
      {
        keyword: "Blocking query",
        title: "Get registry changes at once",
        scene: "watch",
        body: [
          "With a Consul **blocking query**, a client sends the last X-Consul-Index it got as index, and the answer waits until the state changes or the wait time ends. microservices.io calls this way, where the client asks the registry and picks an instance itself, **client-side discovery**.",
          "Watching the same deregistration with blocking queries, the client's list was down to a at 0.04 s, and c joined at 0.55 s, once it passed its first health check. 0 requests failed.",
        ],
        note: {
          kind: "cost",
          text: "microservices.io notes that it couples the client to the registry and needs discovery logic for each language and framework. And an instance that dies without deregistering is unknown to the registry too.",
        },
      },
      {
        keyword: "Health check",
        title: "Take dead instances out with a health check",
        scene: "crash",
        body: [
          "A Consul HTTP **health check** treats a 2xx response as healthy, 429 as a warning, and anything else as a failure. failures_before_critical defaults to 0, so the first failure makes it critical, and a critical instance leaves the passing list and DNS answers.",
          "This run killed b without deregistering it. Once the check every 1 s saw the failure, the client's list was down to a at 0.72 s, and 6 requests to b failed in between.",
        ],
        note: {
          kind: "limit",
          text: "Requests reach a dead instance for up to a check interval. When we are the ones stopping it, why not take it out of the list first?",
        },
      },
      {
        keyword: "Deregistration",
        title: "Remove from the list, then stop",
        scene: "drain",
        body: [
          "A Eureka client sends a cancel request to the server on shutdown and leaves the registry (**deregistration**). A Kubernetes EndpointSlice sets the terminating condition once a pod starts being deleted, and ready is true only when serving and not terminating.",
          "With b deregistered first, the client's list was down to a at 0.04 s, and when b was killed at 2.14 s no requests were going to it. 0 requests failed.",
        ],
      },
    ],
  },
};
