import type { SceneId } from "@/entities/pattern/catalog/dns-failover/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/dns-failover.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/dns-failover에서 BIND 9.20과 Unbound 1.26으로 기록한 로컬 실행을
// 다시 그립니다.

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
        term: "리졸버 캐시",
        gloss:
          "리졸버가 권한 DNS 서버에서 받은 답을 레코드의 TTL 동안 보관했다가 같은 질의에 다시 쓰는 저장소입니다.",
      },
      {
        term: "DNS 장애 조치",
        gloss:
          "헬스 체크 결과에 따라 이름이 가리키는 주소를 정상인 엔드포인트로 바꿔 트래픽을 넘기는 방법입니다.",
      },
      {
        term: "헬스 체크",
        gloss: "정해진 간격으로 엔드포인트에 요청을 보내 정상인지 확인하는 검사입니다.",
        slug: "health-check",
      },
      {
        term: "TTL",
        gloss:
          "레코드를 캐시해도 되는 시간입니다. 이 시간이 지나면 리졸버는 권한 서버에 다시 묻습니다.",
      },
      {
        term: "클라이언트 DNS 캐시",
        gloss:
          "애플리케이션이나 런타임이 조회 결과를 리졸버와 따로 보관하는 캐시입니다. JVM의 networkaddress.cache.ttl이 그 예입니다.",
      },
    ],
    chapters: [
      {
        keyword: "리졸버 캐시",
        title: "이름 하나로 서버 가리키기",
        scene: "none",
        body: [
          "클라이언트는 api.app.test 같은 이름을 리졸버에 묻고, 리졸버는 권한 DNS 서버에서 받은 답을 보관했다가 다시 씁니다(**리졸버 캐시**). RFC 1035는 TTL을 레코드를 캐시해도 되는 시간으로 정의합니다.",
          "이 장면은 한 Docker VM 위 컨테이너로 흉내 낸 로컬 실행입니다. BIND 9.20이 app.test의 권한 서버, Unbound 1.26이 캐시하는 리졸버이고, 클라이언트는 요청마다 이름을 조회해 초당 10건을 보냅니다. a의 웹 서버를 SIGKILL로 죽였지만 레코드를 바꾸는 쪽이 없어 그 뒤로 보낸 118건이 모두 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "레코드가 a를 가리키는 동안 요청은 계속 a로 갑니다. 그렇다면 a의 상태를 보고 레코드를 바꾸면 어떨까요?",
        },
      },
      {
        keyword: "DNS 장애 조치",
        title: "헬스 체크로 레코드 바꾸기",
        scene: "switch",
        body: [
          "Route 53의 장애 조치 레코드는 기본 레코드가 정상이면 기본으로, 기본이 비정상이고 보조가 정상이면 보조로, 둘 다 비정상이면 기본으로 답합니다(**DNS 장애 조치**). 어느 쪽이 정상인지는 레코드에 붙인 **헬스 체크**로 정합니다.",
          "이 장면에서는 권한 서버 옆의 검사기가 1초마다 a를 묻고, 3번 연속 실패하면 api.app.test를 b로 바꾸고 영역을 다시 읽습니다. 레코드는 3.06초에 b로 바뀌었습니다. 보낸 시각으로 보면 요청은 5.33초까지 a로 가서 실패했고, 5.43초부터 b가 받았습니다. 실패한 요청은 54건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "레코드가 바뀐 뒤에도 2초 넘게 요청이 a로 갔습니다. 리졸버가 캐시한 옛 답을 만료될 때까지 쓰기 때문입니다. 그렇다면 그 시간을 정하는 TTL은 얼마로 둬야 할까요?",
        },
      },
      {
        keyword: "TTL",
        title: "TTL 동안 옛 주소 쓰기",
        scene: "ttl",
        body: [
          "Route 53 문서는 **TTL**을 길게 두면 리졸버가 Route 53에 묻는 횟수가 줄어 지연과 요금이 줄지만, 레코드 변경이 반영되는 데 더 오래 걸린다고 설명합니다. 헬스 체크를 붙인 레코드에는 클라이언트가 상태 변화에 빨리 반응하도록 TTL을 60초 이하로 두라고 권합니다.",
          "같은 장애를 TTL 30초로 기록했습니다. 레코드는 3.04초에 b로 바뀌었지만, Unbound는 부하가 시작될 때 받은 답을 TTL이 거의 끝날 때까지 약 29초 동안 썼습니다. 클라이언트는 25.11초에야 b로 옮겼고 251건이 실패했습니다. TTL 5초에서는 54건이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "TTL을 줄이면 리졸버가 권한 서버에 더 자주 묻고, Route 53에서는 요금도 늘어납니다. 그리고 TTL은 리졸버가 지키는 값입니다. 클라이언트가 주소를 따로 캐시하면 어떻게 될까요?",
        },
      },
      {
        keyword: "클라이언트 DNS 캐시",
        title: "TTL을 따르지 않는 클라이언트",
        scene: "pinned",
        body: [
          "JVM은 [DNS 조회](dns-resolution) 결과를 networkaddress.cache.ttl 동안 따로 캐시합니다(**클라이언트 DNS 캐시**). Oracle 문서는 보안 관리자가 있으면 기본값이 영원히 캐시하는 -1이고, 없으면 구현마다 다르다고 설명합니다. AWS SDK for Java 문서는 일부 설정에서 JVM이 재시작할 때까지 DNS 항목을 갱신하지 않는다고 경고하고 5초를 권합니다.",
          "이 장면의 클라이언트는 시작할 때 한 번만 조회하고 그 주소를 계속 씁니다. 레코드는 3.05초에 b로 바뀌었고 리졸버도 5.62초부터 b를 답했지만, 클라이언트는 다시 묻지 않아 137건을 모두 a로 보내 실패했습니다. 이미 맺은 연결도 옮겨 가지 않습니다. Traffic Manager 문서는 DNS 수준의 전환이 기존 연결에 영향을 줄 수 없다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "DNS 장애 조치는 이름을 다시 묻는 클라이언트만 옮깁니다. 주소는 그대로 두고 그 주소를 받는 장비를 바꾸는 방법은 [가상 IP 장애 조치](virtual-ip-failover)에서 다룹니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Resolver cache",
        gloss:
          "Where a resolver keeps the answers it got from the authoritative server for the record's TTL and reuses them for the same query.",
      },
      {
        term: "DNS failover",
        gloss:
          "Moving traffic by changing the address a name points to, toward a healthy endpoint, by the result of health checks.",
      },
      {
        term: "Health check",
        gloss:
          "A check that sends a request to an endpoint at a set interval to see whether it is healthy.",
        slug: "health-check",
      },
      {
        term: "TTL",
        gloss:
          "How long a record may be cached. After it passes, the resolver asks the authoritative server again.",
      },
      {
        term: "Client DNS cache",
        gloss:
          "A cache in the application or runtime that keeps lookup results apart from the resolver, such as the JVM's networkaddress.cache.ttl.",
      },
    ],
    chapters: [
      {
        keyword: "Resolver cache",
        title: "Point one name at a server",
        scene: "none",
        body: [
          "A client asks a resolver for a name such as api.app.test, and the resolver keeps the answer it got from the authoritative DNS server and reuses it (the **resolver cache**). RFC 1035 defines the TTL as the time a record may be cached.",
          "This scene is a local run, emulated with containers on one Docker VM. BIND 9.20 is authoritative for app.test, Unbound 1.26 is the caching resolver, and the client looks the name up before every request, 10 requests a second. a's web server was killed with SIGKILL, but nothing changed the record, so all 118 requests sent after that failed.",
        ],
        note: {
          kind: "limit",
          text: "As long as the record points at a, requests keep going to a. So why not change the record by a's health?",
        },
      },
      {
        keyword: "DNS failover",
        title: "Change the record by a health check",
        scene: "switch",
        body: [
          "Route 53 failover records answer with the primary while it is healthy, with the secondary when the primary is unhealthy and the secondary healthy, and with the primary when both are unhealthy (**DNS failover**). A **health check** attached to each record decides which is healthy.",
          "In this scene a checker beside the authoritative server asks a every second and, after 3 failures in a row, points api.app.test at b and reloads the zone. The record changed to b at 3.06 s. By send time, requests still went to a and failed until 5.33 s, and b took them from 5.43 s. 54 requests failed.",
        ],
        note: {
          kind: "limit",
          text: "Requests went to a for over 2 s after the record changed, because the resolver uses its cached answer until it expires. So what should the TTL that sets that time be?",
        },
      },
      {
        keyword: "TTL",
        title: "Use the old address for the TTL",
        scene: "ttl",
        body: [
          "The Route 53 docs say a longer **TTL** means fewer calls from resolvers to Route 53, which reduces latency and the bill, but changes to the record take longer to take effect. For records with a health check they recommend a TTL of 60 seconds or less so clients respond quickly to changes in health status.",
          "The same failure recorded with a TTL of 30 s: the record changed to b at 3.04 s, but Unbound kept the answer it got when the load started for about 29 s, nearly the whole TTL. The client moved to b only at 25.11 s, and 251 requests failed, against 54 with a TTL of 5 s.",
        ],
        note: {
          kind: "cost",
          text: "A shorter TTL makes resolvers ask the authoritative server more often, and on Route 53 it costs more. And the TTL is what resolvers honour. What if the client caches the address itself?",
        },
      },
      {
        keyword: "Client DNS cache",
        title: "Clients that ignore the TTL",
        scene: "pinned",
        body: [
          "The JVM caches [lookup](dns-resolution) results itself for networkaddress.cache.ttl (a **client DNS cache**). The Oracle docs say the default is -1, cache forever, when a security manager is installed, and implementation-specific otherwise. The AWS SDK for Java docs warn that some configurations never refresh DNS entries until the JVM restarts, and recommend 5 seconds.",
          "The client in this scene looks the name up once at start and keeps the address. The record changed to b at 3.05 s and the resolver answered b from 5.62 s, but the client never asked again and sent all 137 requests to a, where they failed. Existing connections do not move either: the Traffic Manager docs note that a switch at the DNS level cannot influence them.",
        ],
        note: {
          kind: "limit",
          text: "DNS failover moves only clients that ask for the name again. Keeping the address and changing the machine that takes it is covered in [virtual IP failover](virtual-ip-failover).",
        },
      },
    ],
  },
};
