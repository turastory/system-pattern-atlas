import type { SceneId } from "@/entities/pattern/catalog/dns-resolution/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/dns-resolution.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/dns-resolution에서 BIND 9.20, Unbound 1.26, Go 1.26, JDK 21로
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
        term: "재귀 리졸버",
        gloss: "클라이언트 대신 루트부터 권한 서버까지 차례로 물어 답을 찾아 주는 서버입니다.",
      },
      {
        term: "리졸버 캐시",
        gloss: "리졸버가 받은 답과 위임 정보를 보관했다가 같은 질의에 다시 쓰는 저장소입니다.",
      },
      {
        term: "TTL",
        gloss: "레코드를 캐시에 둘 수 있는 시간입니다. 이 시간이 지나면 리졸버는 다시 묻습니다.",
      },
      {
        term: "네거티브 캐싱",
        gloss:
          "이름이 없다는 답(NXDOMAIN)도 정해진 시간 동안 캐시하는 동작입니다. 그 시간은 SOA 레코드에서 정합니다.",
      },
      {
        term: "클라이언트 DNS 캐시",
        gloss:
          "애플리케이션이나 런타임이 조회 결과를 리졸버와 따로 보관하는 캐시입니다. JVM의 networkaddress.cache.ttl이 그 예입니다.",
      },
      {
        term: "ndots",
        gloss:
          "resolv.conf의 옵션입니다. 이름의 점이 이 값보다 적으면 검색 도메인을 붙인 이름부터 묻습니다.",
      },
    ],
    chapters: [
      {
        keyword: "재귀 리졸버",
        title: "루트부터 따라 내려가기",
        scene: "walk",
        body: [
          "RFC 1034는 이름 정보를 가진 프로그램을 네임 서버, 클라이언트 요청에 따라 네임 서버에서 정보를 꺼내는 프로그램을 리졸버라고 부릅니다. 네임 서버는 답 대신 답에 더 가까운 다른 서버를 알려 줄 수 있고(referral), 리졸버는 그 서버에 다시 묻습니다(**재귀 리졸버**).",
          "이 장면은 한 Docker VM 위 컨테이너로 만든 로컬 실행입니다. BIND 9.20이 실험용 루트, test., app.test.를 맡고, 서버마다 응답을 20ms씩 늦췄습니다. 캐시가 빈 Unbound 1.26에 api.app.test를 묻자 루트에 4번, TLD에 1번, 권한 서버에 1번 물었고, dig는 192ms 뒤 답을 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "조회마다 세 서버를 거치면 그만큼 기다립니다. 같은 이름을 다시 물을 때도 이 길을 다시 가야 할까요?",
        },
      },
      {
        keyword: "리졸버 캐시",
        title: "받은 답 다시 쓰기",
        scene: "cached",
        body: [
          "RFC 1034의 리졸버 알고리즘은 받은 위임 정보를 캐시하고, 다음 질의는 캐시에 있는 가장 가까운 네임 서버부터 시작합니다(**리졸버 캐시**).",
          "이 실행에서 같은 이름을 다시 묻자 리졸버는 아무에게도 묻지 않고 0ms에 답했습니다. 같은 영역의 www.app.test는 루트와 TLD를 건너뛰고 권한 서버에만 1번 물어 22ms가 걸렸습니다.",
        ],
        note: {
          kind: "cost",
          text: "캐시한 답은 권한 서버의 레코드가 바뀌어도 그대로 남습니다. 리졸버는 이 답을 얼마 동안 써도 될까요?",
        },
      },
      {
        keyword: "TTL",
        title: "TTL 동안 옛 답 주기",
        scene: "stale",
        body: [
          "RFC 1034는 **TTL**을 레코드를 캐시에 둘 수 있는 시간의 한도로 정의합니다. Route 53 문서는 TTL을 길게 두면 리졸버가 묻는 횟수가 줄어 지연과 요금이 줄지만, 레코드 변경이 반영되는 데 더 오래 걸린다고 설명합니다.",
          "TTL 10초인 api.app.test를 0초에 a에서 b로 바꿨습니다. 권한 서버는 0.06초에 b로 답했지만, 리졸버는 캐시한 a를 5.96초까지 계속 돌려줬습니다. 바꾸기 전에 캐시한 답의 남은 TTL만큼입니다. 헬스 체크로 레코드를 바꾸는 [DNS 장애 조치](dns-failover)도 이 시간만큼 늦게 퍼집니다.",
        ],
        note: {
          kind: "cost",
          text: "TTL을 줄이면 변경은 빨리 퍼지지만 질의가 늘어납니다. 그렇다면 없는 이름을 물었을 때의 답은 어떻게 될까요?",
        },
      },
      {
        keyword: "네거티브 캐싱",
        title: "없는 이름도 캐시하기",
        scene: "negative",
        body: [
          "RFC 2308은 이름이 없다는 답도 캐시하게 합니다(**네거티브 캐싱**). 응답 시간과 서버 사이 메시지 수를 줄이기 위해서입니다. 캐시할 시간은 SOA 레코드의 MINIMUM 값과 SOA 자신의 TTL 중 작은 값입니다.",
          "SOA TTL 30초, MINIMUM 10초인 영역에서 없는 new.app.test를 물어 NXDOMAIN을 받고, 1.81초 뒤 그 이름을 추가했습니다. 권한 서버는 0.26초에 답했지만 리졸버는 8.15초까지 NXDOMAIN을 돌려줬고, 그동안 권한 서버에 한 번도 묻지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "Route 53 문서는 지운 레코드를 다시 만들면 리졸버가 없다는 답을 캐시한 동안 사용자가 그 자원에 닿지 못한다고 경고합니다. 리졸버 말고 애플리케이션 안에도 캐시가 있다면 어떨까요?",
        },
      },
      {
        keyword: "클라이언트 DNS 캐시",
        title: "런타임이 한 번 더 캐시하기",
        scene: "client",
        body: [
          "Java의 InetAddress는 성공한 조회를 networkaddress.cache.ttl 동안 따로 캐시합니다(**클라이언트 DNS 캐시**). 보안 관리자가 없으면 기간은 구현마다 다르고, OpenJDK 21 소스의 기본값은 30초입니다.",
          "3장과 같은 변경을 Go와 JDK 21 클라이언트가 250ms마다 조회하며 지켜봤습니다. Go는 리졸버의 캐시가 끝나자 바로 5.92초에 b로 옮겼고, 40초 동안 리졸버에 316번 물었습니다. JVM은 리졸버에 4번만 물었고, 첫 조회에서 30초가 지난 27.13초에야 b로 옮겼습니다.",
        ],
        note: {
          kind: "limit",
          text: "캐시가 겹치면 변경이 늦게 보입니다. 반대로 조회 하나가 여러 질의로 불어나기도 합니다. Kubernetes 파드의 resolv.conf가 그 예입니다.",
        },
      },
      {
        keyword: "ndots",
        title: "검색 도메인으로 늘어나는 질의",
        scene: "ndots",
        body: [
          "Kubernetes 파드의 resolv.conf에는 네임스페이스와 클러스터 도메인으로 된 검색 목록과 options ndots:5가 들어갑니다. resolv.conf(5)에 따르면 점이 **ndots**보다 적은 이름은 검색 목록의 도메인을 차례로 붙여 먼저 묻습니다.",
          "같은 설정의 컨테이너에서 Go 리졸버로 api.app.test를 조회하자 검색 도메인 3개를 붙인 이름과 원래 이름을 A와 AAAA로 물어 질의가 8번이었습니다. 끝에 점을 찍은 api.app.test.는 2번이었습니다. glibc의 getent는 A만 물어 4번과 1번이었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Recursive resolver",
        gloss:
          "A server that finds an answer for the client by asking from the root down to the authoritative server.",
      },
      {
        term: "Resolver cache",
        gloss:
          "Where a resolver keeps answers and delegations it received and reuses them for later queries.",
      },
      {
        term: "TTL",
        gloss: "How long a record may stay in a cache. After it passes, the resolver asks again.",
      },
      {
        term: "Negative caching",
        gloss:
          "Caching the answer that a name does not exist (NXDOMAIN) for a time set by the SOA record.",
      },
      {
        term: "Client DNS cache",
        gloss:
          "A cache in the application or runtime that keeps lookup results apart from the resolver, such as the JVM's networkaddress.cache.ttl.",
      },
      {
        term: "ndots",
        gloss:
          "A resolv.conf option: a name with fewer dots than this is first tried with the search domains appended.",
      },
    ],
    chapters: [
      {
        keyword: "Recursive resolver",
        title: "Walk down from the root",
        scene: "walk",
        body: [
          "RFC 1034 calls the programs that hold name information name servers, and the programs that extract it from them for clients resolvers. A name server may answer with a referral to another server closer to the answer, and the resolver asks that server next (a **recursive resolver**).",
          "This scene is a local run, built from containers on one Docker VM. BIND 9.20 serves a lab root, test. and app.test., each delaying its replies by 20 ms. Asked for api.app.test with an empty cache, Unbound 1.26 sent 4 queries to the root, 1 to the TLD server and 1 to the authoritative server, and dig got the answer after 192 ms.",
        ],
        note: {
          kind: "limit",
          text: "Going through three servers on every lookup means waiting for all of them. Does the same name have to take that path again?",
        },
      },
      {
        keyword: "Resolver cache",
        title: "Reuse the answers",
        scene: "cached",
        body: [
          "The resolver algorithm in RFC 1034 caches the delegations it receives and starts the next query from the closest name servers it has (the **resolver cache**).",
          "In this run the same name asked again came back in 0 ms without asking anyone. www.app.test, in the same zone, skipped the root and the TLD, asked only the authoritative server once, and took 22 ms.",
        ],
        note: {
          kind: "cost",
          text: "A cached answer stays even when the record on the authoritative server changes. How long may the resolver use it?",
        },
      },
      {
        keyword: "TTL",
        title: "Old answers for the TTL",
        scene: "stale",
        body: [
          "RFC 1034 defines the **TTL** as a time limit on how long a record can be kept in a cache. The Route 53 docs say a longer TTL means fewer calls from resolvers, which reduces latency and the bill, but changes to the record take longer to take effect.",
          "api.app.test, with a TTL of 10 s, was changed from a to b at 0 s. The authoritative server answered b at 0.06 s, but the resolver kept returning its cached a until 5.96 s, the TTL left on the answer it had cached before the change. [DNS failover](dns-failover), which changes the record by a health check, spreads this much later too.",
        ],
        note: {
          kind: "cost",
          text: "A shorter TTL spreads changes sooner but brings more queries. And what happens to the answer for a name that does not exist?",
        },
      },
      {
        keyword: "Negative caching",
        title: "Cache missing names too",
        scene: "negative",
        body: [
          "RFC 2308 has resolvers cache the answer that a name does not exist (**negative caching**), to cut response time and the number of messages between servers. The time is the lesser of the SOA record's MINIMUM field and the SOA's own TTL.",
          "In a zone with SOA TTL 30 s and MINIMUM 10 s, a lookup of the missing new.app.test got NXDOMAIN, and the name was added 1.81 s later. The authoritative server answered it at 0.26 s, but the resolver returned NXDOMAIN until 8.15 s and did not ask the authoritative server once in between.",
        ],
        note: {
          kind: "limit",
          text: "The Route 53 docs warn that if you delete a valid record and recreate it, users cannot reach the resource while resolvers cache the negative answer. What if there is another cache inside the application?",
        },
      },
      {
        keyword: "Client DNS cache",
        title: "The runtime caches again",
        scene: "client",
        body: [
          "Java's InetAddress caches successful lookups itself for networkaddress.cache.ttl (a **client DNS cache**). Without a security manager the period is implementation specific, and the default in the OpenJDK 21 source is 30 seconds.",
          "A Go client and a JDK 21 client looked the name up every 250 ms through the change in chapter 3. Go moved to b at 5.92 s, as soon as the resolver's cache expired, and sent 316 queries to the resolver in 40 s. The JVM sent only 4 and moved to b at 27.13 s, 30 s after its first lookup.",
        ],
        note: {
          kind: "limit",
          text: "Stacked caches make changes show up late. The opposite also happens: one lookup grows into several queries, as with a Kubernetes pod's resolv.conf.",
        },
      },
      {
        keyword: "ndots",
        title: "Search domains multiply the queries",
        scene: "ndots",
        body: [
          "A Kubernetes pod's resolv.conf has a search list of its namespace and the cluster domain, and options ndots:5. Per resolv.conf(5), a name with fewer dots than **ndots** is first tried with each search domain appended.",
          "In a container with the same settings, Go's resolver looked up api.app.test with the three search domains and then the name itself, each as A and AAAA: 8 queries. api.app.test. with a final dot took 2. glibc's getent asked only for A: 4 and 1.",
        ],
      },
    ],
  },
};
