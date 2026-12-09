import type { SceneId } from "@/entities/pattern/catalog/sticky-session/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/sticky-session.tsv
// 기록한 실행: research/verify/sticky-session/run.sh (results.tsv, recordedRuns.ts)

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
        term: "인메모리 세션",
        gloss:
          "로그인 상태 같은 세션 데이터를 그 요청을 받은 서버 프로세스의 메모리에 두는 방식입니다.",
      },
      {
        term: "스티키 세션",
        gloss:
          "로드 밸런서가 한 사용자의 요청을 세션 동안 같은 서버로 계속 보내는 기능입니다. 세션 어피니티라고도 부릅니다.",
      },
      {
        term: "IP 해시",
        gloss:
          "클라이언트 주소의 해시로 서버를 고르는 방법입니다. nginx의 ip_hash는 IPv4 주소의 앞 세 옥텟을 씁니다.",
      },
      {
        term: "일관 해싱",
        gloss: "서버가 늘거나 줄 때 일부 키만 다른 서버로 옮기는 해시 방법입니다.",
        slug: "consistent-hashing",
      },
      {
        term: "외부 세션 저장소",
        gloss: "세션을 Redis나 Memcached 같은 공용 저장소에 두어 어느 서버든 읽게 하는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "인메모리 세션",
        title: "세션을 서버 메모리에 두기",
        scene: "none",
        body: [
          "가장 단순한 웹 서버는 로그인할 때 만든 세션을 자기 프로세스의 메모리에 둡니다. 이것이 **인메모리 세션**입니다. 서버가 한 대면 문제가 없습니다. 서버를 여러 대 두고 로드 밸런서가 요청을 라운드 로빈으로 나누면, 로그인을 받은 서버와 다음 요청을 받는 서버가 달라집니다.",
          "이 장면은 사용자 9명이 로그인한 뒤 GET /me를 3번씩 부르는 모델입니다. 이 시뮬레이션에서 27건 중 21건이 401이었습니다. 같은 구성을 한 머신의 Docker에서 기록했습니다. 운영 트래픽이 아니라 로컬 실행이고, 사용자 300명이 nginx 1.30.8 뒤의 Go 서버 3대에 10번씩 요청했습니다. 3,000건 중 2,023건이 401이었고 300명 모두 401을 한 번 이상 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "세션은 로그인을 받은 서버에만 있습니다. 그렇다면 같은 사용자의 요청을 늘 그 서버로 보내면 어떨까요?",
        },
      },
      {
        keyword: "스티키 세션",
        title: "쿠키로 같은 서버에 붙이기",
        scene: "cookie",
        body: [
          "**스티키 세션**은 로드 밸런서가 사용자의 세션을 한 서버에 묶어, 세션 동안의 요청을 모두 그 서버로 보내는 기능입니다. AWS Application Load Balancer는 첫 요청을 알고리즘대로 보낸 뒤 그 대상을 담은 AWSALB 쿠키를 응답에 붙이고, 그 쿠키가 오면 같은 대상으로 보냅니다. 이 방식은 클라이언트가 쿠키를 지원해야 하고, 쿠키를 읽는 [L7 로드 밸런서](l4-l7-load-balancer)가 필요합니다.",
          "nginx의 sticky cookie도 같은 방식으로 고른 서버를 쿠키에 담고, 1.29.6부터 오픈 소스에 들어 있습니다. 이 시뮬레이션에서 401은 0건이었습니다. 기록한 실행에서 sticky cookie는 3,000건을 401 없이 1,090건, 1,020건, 890건으로 나눴습니다.",
        ],
        note: {
          kind: "limit",
          text: "쿠키를 쓰려면 로드 밸런서가 HTTP를 읽어야 합니다. 그렇다면 쿠키 없이 클라이언트 주소로 묶으면 어떨까요?",
        },
      },
      {
        keyword: "IP 해시",
        title: "클라이언트 주소로 서버 고르기",
        scene: "nat",
        body: [
          "**IP 해시**는 클라이언트 주소의 해시로 서버를 고릅니다. nginx의 ip_hash는 IPv4 주소의 앞 세 옥텟을 키로 쓰고, Kubernetes Service는 sessionAffinity를 ClientIP로 두면 같은 클라이언트 주소의 연결을 같은 파드로 보냅니다. 문제는 주소가 사용자와 같지 않다는 점입니다. 한 사무실이 NAT 주소 하나로 나가면 그 사람들은 모두 한 서버로 갑니다.",
          "이 장면은 9명 중 6명이 같은 NAT 주소를 씁니다. 이 시뮬레이션에서 27건 중 21건이 c로 갔습니다. 기록한 실행에서 300명이 모두 다른 /24 주소를 쓰자 990건, 1,000건, 1,010건으로 나뉘었고, 300명 중 240명이 한 주소를 쓰자 3,000건 중 2,590건이 한 서버로 갔습니다. 쿠키로 묶어도 요청이 많은 사용자는 나눌 수 없습니다. 6명이 200번씩 부르자 sticky cookie는 1,360건, 1,520건, 1,260건으로 나눴습니다. Azure 설계 지침은 스티키 세션이 [스케일 아웃](horizontal-scaling)을 제한하고, 요청이 많은 사용자의 트래픽을 여러 인스턴스에 나눌 수 없다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "묶인 사용자는 다른 서버가 한가해도 옮겨 가지 않습니다. 그렇다면 묶인 서버가 사라지면 그 사용자는 어떻게 될까요?",
        },
      },
      {
        keyword: "스티키 세션",
        title: "서버를 빼면 그 서버의 세션 잃기",
        scene: "remove",
        body: [
          "쿠키가 가리키는 서버가 없어지면 로드 밸런서는 다른 서버를 고릅니다. nginx는 지정된 서버가 요청을 처리할 수 없으면 아직 묶이지 않은 클라이언트처럼 새 서버를 고르고, AWS ALB도 쿠키가 등록 해제되거나 비정상인 대상을 가리키면 새 대상을 고르고 쿠키를 고칩니다. 요청은 계속 처리되지만, 사라진 서버의 메모리에 있던 세션은 함께 사라집니다.",
          "이 장면은 1라운드 뒤 c를 목록에서 뺍니다. 이 시뮬레이션에서 c에 묶인 3명만 401을 받고 다시 로그인했습니다. 기록한 실행에서 c를 빼고 nginx를 다시 읽게 하자 c에 묶여 있던 94명이 정확히 401을 받았고, 다른 사용자는 401이 없었습니다. 배포로 서버를 내릴 때 요청을 먼저 빼는 방법은 [정상 종료](graceful-shutdown)에서 다룹니다. 요청을 다 마쳐도 메모리의 세션은 남지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "서버가 줄면 세션을 잃습니다. 그렇다면 서버를 더할 때는 부하가 새 서버로 옮겨 갈까요?",
        },
      },
      {
        keyword: "일관 해싱",
        title: "서버를 더해도 기존 사용자는 옮기지 않기",
        scene: "add",
        body: [
          "서버를 가리키는 쿠키는 서버를 더해도 바뀌지 않습니다. 기존 사용자는 원래 서버에 남고, 새 서버는 새로 들어온 사용자만 받습니다. AWS 문서도 대상을 많이 늘리면 스티키 세션 때문에 부하가 고르지 않을 수 있다고 설명하고, 쿠키를 만료시켜 다시 묶는 방법을 안내합니다. 이 시뮬레이션에서 d는 새 사용자의 요청 2건만 받았습니다. 기록한 실행에서 d를 더한 뒤 nginx sticky cookie는 2,250건 중 190건만 d에 보냈고, 모두 새 사용자였습니다.",
          "쿠키 값을 해시해 서버를 고르는 방식은 다르게 움직입니다. Envoy의 hash_policy cookie는 쿠키가 없으면 ttl을 둔 쿠키를 만들어 주고, MAGLEV 같은 **일관 해싱**으로 서버를 고릅니다. 서버를 더하면 일부 키가 새 서버로 옮겨 가고, 그 사용자의 세션은 옛 서버에 남습니다. 기록한 실행에서 Envoy 1.36.4에 d를 더하자 d가 620건을 받았지만, 기존 사용자 78명이 처음 서버를 떠나 401을 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "부하를 옮기려면 세션을 버려야 하고, 세션을 지키면 부하가 옮겨 가지 않습니다. 문제는 세션이 한 서버의 메모리에 있다는 점입니다. 그렇다면 세션을 서버 밖에 두면 어떨까요?",
        },
      },
      {
        keyword: "외부 세션 저장소",
        title: "세션을 서버 밖 저장소에 두기",
        scene: "store",
        body: [
          "**외부 세션 저장소**는 세션을 Redis 같은 공용 저장소에 두어 어느 서버든 같은 세션을 읽게 합니다. Twelve-Factor App은 스티키 세션에 결코 기대지 말라고 하고, 세션 상태는 만료 시간을 지원하는 Memcached나 Redis 같은 저장소에 두기 좋다고 설명합니다. Azure 지침도 어느 인스턴스든 어느 요청이든 처리할 수 있게 하라고 권합니다.",
          "이 장면은 라운드 로빈으로 보내고 1라운드 뒤 c를 뺍니다. 이 시뮬레이션에서 401은 0건이었습니다. 기록한 실행에서 Redis 7.4에 세션을 두자 3,000건이 401 없이 1,002건, 993건, 1,005건으로 나뉘었습니다. 요청이 많은 사용자가 섞여도 1,376건, 1,382건, 1,382건이었고, c를 빼도 401은 0건이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "모든 요청이 저장소를 한 번 더 거치고, 저장소가 멈추면 모든 서버가 세션을 읽지 못합니다. 기록한 실행에서 GET /me의 p50은 메모리 세션과 sticky cookie에서 1.5ms, Redis 세션에서 2.28ms였습니다. 각 방법을 한 번씩 돌린 로컬 값입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "In-memory session",
        gloss:
          "Keeping session data such as a login in the memory of the server process that took the request.",
      },
      {
        term: "Sticky session",
        gloss:
          "A load balancer feature that keeps sending one user's requests to the same server for the session; also called session affinity.",
      },
      {
        term: "IP hash",
        gloss:
          "Picking the server by a hash of the client address. nginx's ip_hash uses the first three octets of an IPv4 address.",
      },
      {
        term: "Consistent hashing",
        gloss:
          "A hashing method that moves only some keys to another server when servers are added or removed.",
        slug: "consistent-hashing",
      },
      {
        term: "External session store",
        gloss:
          "Keeping sessions in a shared store such as Redis or Memcached so that any server can read them.",
      },
    ],
    chapters: [
      {
        keyword: "In-memory session",
        title: "Keep the session in the server's memory",
        scene: "none",
        body: [
          "The simplest web server keeps the session it creates at login in its own process memory: an **in-memory session**. With one server nothing goes wrong. With several servers and a load balancer splitting requests round robin, the server that took the login and the one that takes the next request differ.",
          "In this scene nine users log in and then call GET /me three times each. In this simulation 21 of 27 calls got a 401. The same setup was recorded in Docker on one machine: local runs, not production traffic, with 300 users calling three Go servers behind nginx 1.30.8 ten times each. 2,023 of 3,000 calls got a 401, and all 300 users got at least one.",
        ],
        note: {
          kind: "limit",
          text: "The session exists only on the server that took the login. So what if the same user's requests always went to that server?",
        },
      },
      {
        keyword: "Sticky session",
        title: "Pin the user to a server with a cookie",
        scene: "cookie",
        body: [
          "A **sticky session** lets the load balancer bind a user's session to one server, so all requests from the user during the session go there. An AWS Application Load Balancer routes the first request by its algorithm, then adds an AWSALB cookie that encodes the chosen target and routes requests carrying that cookie to the same target. The client must support cookies, and reading the cookie needs an [L7 load balancer](l4-l7-load-balancer).",
          "nginx's sticky cookie works the same way, naming the chosen server in a cookie, and has been in open source nginx since 1.29.6. In this simulation there were no 401s. In the recorded runs sticky cookie split 3,000 calls into 1,090, 1,020 and 890 with no 401s.",
        ],
        note: {
          kind: "limit",
          text: "A cookie means the load balancer must read HTTP. So what if it bound clients by their address instead?",
        },
      },
      {
        keyword: "IP hash",
        title: "Pick the server by client address",
        scene: "nat",
        body: [
          "An **IP hash** picks the server by a hash of the client address. nginx's ip_hash uses the first three octets of the IPv4 address as the key, and a Kubernetes Service with sessionAffinity set to ClientIP passes connections from one client address to the same Pod. The trouble is that an address is not a user. When an office leaves through one NAT address, everyone in it lands on one server.",
          "In this scene six of nine users share one NAT address. In this simulation 21 of 27 calls went to c. In the recorded runs, 300 users each in their own /24 split 990, 1,000 and 1,010; with 240 of the 300 behind one address, 2,590 of 3,000 calls went to one server. A cookie cannot split a heavy user either: with six users calling 200 times each, sticky cookie split 1,360, 1,520 and 1,260. Azure's design guidance says stickiness limits the ability to [scale out](horizontal-scaling), for example traffic from a high-volume user will not be distributed across instances.",
        ],
        note: {
          kind: "cost",
          text: "A bound user does not move even when another server is idle. So what happens to that user when the bound server goes away?",
        },
      },
      {
        keyword: "Sticky session",
        title: "Lose a server's sessions when it is removed",
        scene: "remove",
        body: [
          "When the cookie names a server that is gone, the load balancer picks another one. nginx selects a new server as if the client had not been bound yet when the designated server cannot process a request, and an AWS ALB selects a new target and updates the cookie when the cookie refers to a deregistered or unhealthy target. Requests keep being served, but the sessions in the lost server's memory go with it.",
          "This scene removes c after round 1. In this simulation only the 3 users bound to c got a 401 and logged in again. In the recorded run, removing c and reloading nginx gave a 401 to exactly the 94 users bound to c, and to no one else. Taking requests off a server before a deploy stops it is covered in [graceful shutdown](graceful-shutdown). Finishing every request still leaves no session in memory.",
        ],
        note: {
          kind: "limit",
          text: "Fewer servers lose sessions. So does load move to a server that is added?",
        },
      },
      {
        keyword: "Consistent hashing",
        title: "Add a server without moving existing users",
        scene: "add",
        body: [
          "A cookie that names a server does not change when a server is added. Existing users stay where they are, and the new server only gets users who arrive later. AWS also says that when the number of targets increases considerably there is potential for unequal distribution of load due to stickiness, and describes expiring the cookie to rebalance. In this simulation d got only 2 calls, from new users. In the recorded run, after adding d, nginx sticky cookie sent d only 190 of 2,250 calls, all from new users.",
          "Hashing a cookie value behaves differently. Envoy's hash_policy cookie generates a cookie with the given ttl when none is present, and picks the server with **consistent hashing** such as MAGLEV. Adding a server moves some keys to it, and those users' sessions stay on the old server. In the recorded run, adding d to Envoy 1.36.4 gave d 620 calls, but 78 existing users moved off their first server and got a 401.",
        ],
        note: {
          kind: "limit",
          text: "Moving load means dropping sessions, and keeping sessions means load stays put. The root is that a session lives in one server's memory. So what if sessions lived outside the servers?",
        },
      },
      {
        keyword: "External session store",
        title: "Keep sessions in a store outside the servers",
        scene: "store",
        body: [
          "An **external session store** keeps sessions in a shared store such as Redis, so every server reads the same session. The Twelve-Factor App says sticky sessions should never be used or relied upon, and that session state is a good candidate for a datastore that offers time-expiration, such as Memcached or Redis. Azure's guidance likewise says to make sure any instance can handle any request.",
          "This scene sends requests round robin and removes c after round 1. In this simulation there were no 401s. In the recorded runs with sessions in Redis 7.4, 3,000 calls split 1,002, 993 and 1,005 with no 401s. With heavy users mixed in they split 1,376, 1,382 and 1,382, and removing c gave no 401s.",
        ],
        note: {
          kind: "cost",
          text: "Every request makes one more trip to the store, and when the store stops no server can read a session. In the recorded runs GET /me had a p50 of 1.5 ms with in-memory sessions and sticky cookie and 2.28 ms with sessions in Redis: local values from one run of each.",
        },
      },
    ],
  },
};
