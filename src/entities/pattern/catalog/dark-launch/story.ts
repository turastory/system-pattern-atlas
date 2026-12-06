import type { SceneId } from "@/entities/pattern/catalog/dark-launch/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/dark-launch.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/dark-launch에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (이 페이지의 Go Shadow를 쓰는 애플리케이션, Go 백엔드 v1/v2, nginx 1.30.7, Envoy 1.36.4).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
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
        term: "컷오버",
        gloss: "트래픽을 옛 백엔드에서 새 백엔드로 한 번에 옮기는 전환입니다.",
      },
      {
        term: "섀도 트래픽",
        gloss: "실제 요청의 사본을 새 경로에 보내고 그 응답은 사용자에게 주지 않는 트래픽입니다.",
      },
      {
        term: "응답 비교",
        gloss: "새 경로의 응답을 옛 경로의 응답과 견줘 차이를 기록하는 일입니다.",
      },
      {
        term: "동기 섀도",
        gloss: "새 경로를 사용자 요청 안에서 불러 그 시간을 사용자가 함께 기다리는 방식입니다.",
      },
      {
        term: "트래픽 미러링",
        gloss: "프록시가 요청을 복제해 다른 백엔드에도 보내는 기능입니다.",
      },
      {
        term: "부수 효과",
        gloss: "결제, 메일, 쓰기처럼 요청이 응답 말고 바깥에 남기는 변화입니다.",
      },
    ],
    chapters: [
      {
        keyword: "컷오버",
        title: "새 백엔드로 한 번에 바꾸기",
        scene: "cutover",
        body: [
          "가장 단순한 출시는 트래픽을 옛 백엔드에서 새 백엔드로 한 번에 옮기는 **컷오버**입니다. 새 백엔드의 느림과 버그를 처음 겪는 것은 사용자입니다.",
          "이 장면은 한 머신의 Docker에서 기록한 로컬 실행입니다. v1은 20ms 뒤에 가격을 답하고, v2는 120ms 뒤에 답하며 33번째 상품마다 가격이 1 다릅니다. 20ms마다 요청을 하나씩 보내고 1.5초부터 v2로 보냈습니다. 점 하나가 요청 하나이고, 높이는 응답 시간입니다.",
          "사용자 응답 시간의 중앙값은 v1에서 22.7ms, v2에서 125.7ms였습니다. v2로 간 75개 중 2개는 틀린 가격을 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "느림도 틀린 가격도 사용자가 먼저 봤습니다. 실제 요청을 v2에도 보내되, 사용자에게는 v1의 답만 주면 어떨까요?",
        },
      },
      {
        keyword: "섀도 트래픽",
        title: "실제 요청을 새 경로에도 보내고 결과는 버리기",
        scene: "shadowRaw",
        body: [
          "Martin Fowler는 다크 런칭을 새 백엔드 동작을 기존 사용자의 요청에서 부르되 사용자는 보지 못하게 하는 것으로 설명합니다. 목적은 공개 전에 늘어난 부하와 성능 영향을 가늠하는 것이고, 성능이 나빠지면 [피처 플래그](feature-flag)로 빨리 끌 수 있습니다. 새 경로가 받는 이 사본이 **섀도 트래픽**입니다.",
          "이 페이지의 __Shadow__는 v1의 답을 받은 뒤 같은 요청의 사본을 v2에 보내고, v1의 답을 바로 돌려줍니다. 사본은 자기 [타임아웃](timeout)을 따로 두고 사용자 요청이 끝나도 계속됩니다. 같은 150개 요청에서 사용자 응답 중앙값은 22.4ms였고, v2는 사본 150개를 모두 받았습니다.",
          "아래 줄은 사본 하나의 비교 결과입니다. 응답 전체를 견주자 150개 모두 달랐습니다.",
        ],
        note: {
          kind: "limit",
          text: "두 응답에는 응답 시각 at이 들어 있어, 가격이 같아도 매번 다릅니다. 진짜 차이를 노이즈에서 어떻게 골라낼까요?",
        },
      },
      {
        keyword: "응답 비교",
        title: "매번 다른 필드를 빼고 견주기",
        scene: "shadow",
        body: [
          "**응답 비교**는 매번 달라지는 값을 빼야 쓸모가 있습니다. GitHub의 Scientist는 기본으로 ==로 견주고, compare로 비교 방법을, ignore로 무시할 불일치를 정하게 합니다. Diffy는 같은 옛 코드를 도는 primary와 secondary가 서로 다른 비율을 재서, primary와 candidate의 차이가 그만큼이면 노이즈로 봅니다.",
          "Shadow에 at을 무시하라고 하고 같은 실행을 했습니다. 불일치는 150개 중 5개였고, 모두 상품 번호가 33의 배수인 v2의 가격 오류였습니다. 사용자가 받은 틀린 가격은 0개였고, 사본의 v2 응답 시간 중앙값은 121.3ms였습니다.",
          "v2가 모든 요청에 500으로 답하게 한 실행에서도 사용자 오류는 0개였고, 불일치가 150개 기록됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "v2는 실제 트래픽만큼의 요청을 받고, 그 부하는 v2가 쓰는 저장소까지 갑니다. 그렇다면 사본을 따로 띄우지 않고 같은 요청 안에서 v2를 부르면 더 간단하지 않을까요?",
        },
      },
      {
        keyword: "동기 섀도",
        title: "같은 요청 안에서 새 경로도 기다리기",
        scene: "sync",
        body: [
          "새 경로를 사용자 요청 안에서 부르는 **동기 섀도**는 구현이 단순합니다. GitHub Scientist의 use와 try 블록도 무작위 순서로 차례로 실행되고, README는 Scientist가 시간 초과를 막아 주지 않으며, 막으려면 후보 코드를 백그라운드 작업으로 돌려야 할 것이라고 적습니다.",
          "같은 요청에서 v1을 부른 다음 v2를 부르고 v1의 답을 돌려줬습니다. 비교 결과는 비동기 사본과 같은 5개 불일치였지만, 사용자 응답 중앙값은 146.8ms로 v2의 시간이 더해졌습니다.",
          "GitHub은 merge 재작성에서 Scientist로 두 경로를 운영에서 함께 돌렸습니다. 요청의 1%로 시작해 넓혔고, 5000ms를 넘는 후보 실행을 기록했습니다.",
        ],
        note: {
          kind: "limit",
          text: "사용자는 쓰지도 않는 v2의 응답을 기다렸습니다. 사본을 애플리케이션 대신 앞단 프록시가 보내면 어떨까요?",
        },
      },
      {
        keyword: "트래픽 미러링",
        title: "프록시에서 요청 복제하기",
        scene: "mirror",
        body: [
          "nginx의 **트래픽 미러링**(mirror 지시어)은 원래 요청마다 백그라운드 하위 요청을 만들고 그 응답을 무시합니다. Envoy의 request_mirror_policies는 섀도 클러스터의 응답을 기다리지 않고 기본 클러스터의 응답을 돌려줍니다. Istio도 미러링한 요청을 fire and forget으로 보내고, Host 헤더 뒤에 -shadow를 붙입니다.",
          "v2가 300ms 걸리게 하고 요청마다 새 연결을 열자 nginx를 거친 사용자 응답 중앙값은 25.2ms였습니다. 한 keep-alive 연결로 요청을 차례로 보내자 달랐습니다. nginx는 3초에 11개만 답했고 중앙값은 301.8ms였습니다. 같은 조건에서 Envoy는 120개를 답했고 중앙값은 24.8ms였습니다. nginx 개발자 Roman Arutyunyan은 nginx 메일링 리스트에서 같은 연결의 다음 요청은 미러 하위 요청이 모두 끝날 때까지 처리되지 않으며, 이것이 nginx 미러링 구현의 알려진 부작용이라고 답했습니다.",
        ],
        note: {
          kind: "cost",
          text: "사본이 정말 사용자와 떨어져 있는지는 프록시와 연결 방식에 달려 있고, 이 결과는 nginx 1.30.7과 Envoy 1.36.4에서 관찰한 것입니다. 남은 위험은 무엇을 복제하느냐입니다. 결제 요청까지 복제하면 어떻게 될까요?",
        },
      },
      {
        keyword: "부수 효과",
        title: "쓰기 요청은 복제하지 않기",
        scene: "writes",
        body: [
          "읽기 요청의 사본은 응답만 버리면 끝나지만, 쓰기 요청의 사본은 **부수 효과**를 한 번 더 남깁니다. GitHub Scientist의 README는 데이터를 바꾸지 않는 메서드를 감쌀 때만 안전하다고 적습니다. 같은 일이 두 번 일어나는 장애는 [중복 처리](duplicate-processing)에서 다룹니다.",
          "nginx에 모든 메서드를 미러링하게 하고 결제 요청(POST) 50개를 보내자 원장에 v1과 v2가 남긴 행이 100개였습니다. 이 페이지의 nginx.conf처럼 미러 location에서 GET과 HEAD가 아닌 요청을 204로 끝내자 v2 호출은 0번, 원장 행은 50개였습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cutover",
        gloss: "Moving traffic from the old backend to the new one in a single switch.",
      },
      {
        term: "Shadow traffic",
        gloss: "Copies of real requests sent to a new path whose answers never reach users.",
      },
      {
        term: "Response comparison",
        gloss: "Checking the new path's answer against the old path's and recording differences.",
      },
      {
        term: "Synchronous shadow",
        gloss: "Calling the new path inside the user's request, so the user waits for it too.",
      },
      {
        term: "Traffic mirroring",
        gloss: "A proxy feature that copies requests and sends them to another backend as well.",
      },
      {
        term: "Side effect",
        gloss:
          "A change a request leaves outside its response, such as a charge, a mail or a write.",
      },
    ],
    chapters: [
      {
        keyword: "Cutover",
        title: "Switch to the new backend at once",
        scene: "cutover",
        body: [
          "The simplest launch moves traffic from the old backend to the new one in one **cutover**. Users are the first to meet the new backend's slowness and bugs.",
          "This scene is a local run recorded on one machine in Docker. v1 answers a price after 20 ms; v2 answers after 120 ms and is off by one on every 33rd item. A request went out every 20 ms, to v2 from 1.5 s on. Each dot is one request; its height is the response time.",
          "The median response time was 22.7 ms on v1 and 125.7 ms on v2. Of the 75 requests v2 answered, 2 got a wrong price.",
        ],
        note: {
          kind: "limit",
          text: "Users saw the slowness and the wrong prices first. What if real requests also went to v2, while users got only v1's answers?",
        },
      },
      {
        keyword: "Shadow traffic",
        title: "Send real requests to the new path and drop the result",
        scene: "shadowRaw",
        body: [
          "Martin Fowler describes dark launching as calling new or changed back-end behavior from existing users without them seeing it. The aim is to assess the added load and performance impact before going public, and a [feature flag](feature-flag) can turn it off quickly if performance suffers. The copies the new path receives are **shadow traffic**.",
          "This page's __Shadow__ waits for v1's answer, sends a copy of the same request to v2 and returns v1's answer at once. The copy has its own [timeout](timeout) and outlives the user's request. Over the same 150 requests the median user response took 22.4 ms, and v2 received all 150 copies.",
          "The lower lane shows each copy's comparison. Comparing whole responses, all 150 differed.",
        ],
        note: {
          kind: "limit",
          text: "Both answers carry the answer time at, so they differ every time even when the price agrees. How can the real differences be told apart from the noise?",
        },
      },
      {
        keyword: "Response comparison",
        title: "Compare without the fields that always change",
        scene: "shadow",
        body: [
          "**Response comparison** is useful only once values that change on every call are left out. GitHub's Scientist compares with == by default and lets you set a compare block and ignore blocks for mismatches. Diffy measures how often primary and secondary, both running the old code, disagree, and treats primary versus candidate differences of the same rate as noise.",
          "The same run with Shadow told to ignore at found 5 mismatches in 150, all v2's price bug on items that are multiples of 33. Users got 0 wrong prices, and v2's median answer time for the copies was 121.3 ms.",
          "In a run where v2 answered 500 to everything, users still saw 0 errors and 150 mismatches were recorded.",
        ],
        note: {
          kind: "cost",
          text: "v2 receives as many requests as real traffic, and that load reaches whatever store v2 uses. Then wouldn't it be simpler to call v2 inside the same request instead of sending a separate copy?",
        },
      },
      {
        keyword: "Synchronous shadow",
        title: "Wait for the new path in the same request",
        scene: "sync",
        body: [
          "A **synchronous shadow** calls the new path inside the user's request, which is simple to build. GitHub Scientist's use and try blocks run sequentially in random order too, and its README says Scientist does not protect you from timeouts, as that would likely require running the candidate code in a background job.",
          "The same request called v1, then v2, and returned v1's answer. The comparison found the same 5 mismatches as the asynchronous copy, but the median user response took 146.8 ms, with v2's time added.",
          "GitHub ran both paths in production with Scientist when it rewrote merges. It started at 1% of requests and widened, logging candidate runs over 5000 ms.",
        ],
        note: {
          kind: "limit",
          text: "Users waited for a v2 answer they never used. What if the proxy in front sent the copy instead of the application?",
        },
      },
      {
        keyword: "Traffic mirroring",
        title: "Copy requests at the proxy",
        scene: "mirror",
        body: [
          "nginx **traffic mirroring** (the mirror directive) creates a background mirror subrequest per original request and ignores its response. Envoy request_mirror_policies does not wait for the shadow cluster before returning the primary cluster's response. Istio sends mirrored requests fire and forget too, with -shadow appended to the Host header.",
          "With v2 taking 300 ms and a new connection per request, the median user response through nginx was 25.2 ms. Requests sent one after another on one keep-alive connection told another story: nginx answered only 11 in 3 s, with a median of 301.8 ms. Under the same conditions Envoy answered 120, with a median of 24.8 ms. On the nginx mailing list, nginx developer Roman Arutyunyan explained that the next request on the same connection will not be processed until all mirror subrequests finish, a known side-effect of how mirroring is implemented in nginx.",
        ],
        note: {
          kind: "cost",
          text: "Whether the copy is truly apart from the user depends on the proxy and the connection pattern; this was observed on nginx 1.30.7 and Envoy 1.36.4. What remains is what gets copied. What happens if payment requests are copied too?",
        },
      },
      {
        keyword: "Side effect",
        title: "Never copy writes",
        scene: "writes",
        body: [
          "A copy of a read only needs its answer dropped, but a copy of a write leaves its **side effect** a second time. GitHub Scientist's README says it is only safe for wrapping methods that aren't changing data. Doing the same work twice is covered in [duplicate processing](duplicate-processing).",
          "With nginx mirroring every method, 50 payment requests (POST) left 100 ledger rows, from v1 and v2. Ending every request other than GET and HEAD with 204 in the mirror location, as this page's nginx.conf does, made 0 v2 calls and left 50 rows.",
        ],
      },
    ],
  },
};
