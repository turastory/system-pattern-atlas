import type { SceneId } from "@/entities/pattern/catalog/active-active/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/active-active.tsv (guide.ts와 같은 주장만 씁니다)
// split, lose-one, overload, same-key, home 장면은 research/verify/active-active에서 기록한
// 실행(nginx 1.29.3, PostgreSQL 17.12)이고, latency 장면은 simulation.ts의 모델입니다.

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
        term: "로드 밸런서",
        gloss: "앞단에서 요청을 받아 여러 서버에 나눠 보내는 구성 요소입니다.",
      },
      {
        term: "패시브 헬스 체크",
        gloss: "따로 검사 요청을 보내지 않고, 실제 요청이 실패한 횟수로 서버를 빼는 방식입니다.",
      },
      {
        term: "정적 안정성",
        gloss:
          "의존 대상이 망가져도 새 용량을 띄우지 않고 지금 있는 자원으로 계속 일하는 설계입니다.",
        slug: "static-stability",
      },
      {
        term: "쓰기 충돌",
        gloss:
          "두 곳이 같은 데이터를 동시에 고쳐, 복제한 뒤 어느 값을 남길지 정해야 하는 상황입니다.",
      },
      {
        term: "쓰기 분할",
        gloss: "사용자 ID 같은 키마다 쓰기를 받을 곳을 하나로 정해 쓰기 충돌을 피하는 방식입니다.",
      },
      {
        term: "CRDT",
        gloss:
          "어느 순서로 합쳐도 같은 결과가 나오는 자료 구조입니다. 동시 쓰기를 충돌 없이 합칩니다.",
        slug: "crdt",
      },
      {
        term: "리전 간 지연",
        gloss:
          "멀리 떨어진 리전 사이를 한 번 오가는 시간입니다. 다른 리전의 확인을 기다리는 쓰기마다 붙습니다.",
      },
    ],
    chapters: [
      {
        keyword: "로드 밸런서",
        title: "두 쪽에 요청 나누기",
        scene: "split",
        body: [
          "대기 쪽이 넘겨받을 때까지 쉬는 [액티브-패시브](active-passive)와 달리, 액티브-액티브는 여러 쪽이 동시에 요청을 받습니다. 앞단의 **로드 밸런서**가 요청을 나누고, nginx는 기본으로 가중 라운드 로빈을 씁니다. AWS는 [multi-site active/active](disaster-recovery-strategies)가 배포된 모든 리전에서 트래픽을 받는다고 설명합니다.",
          "이 장면은 nginx 1.29.3 뒤에 백엔드 두 대(b1, b2)를 두고 초당 60건을 보낸 기록입니다. 요청마다 CPU 10ms를 쓰므로 백엔드 한 대는 초당 약 100건이 한계입니다. 두 쪽이 반씩 받아 이용률이 30%씩이었고, 지연 중앙값은 약 12ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "한쪽이 빠지면 그 몫은 남은 쪽이 받아야 합니다. AWS는 active/active에는 장애 조치가 따로 없고, 리전 하나를 잃었을 때 트래픽이 그 리전을 피해 가는지, 남은 리전이 모든 트래픽을 감당하는지를 시험하라고 설명합니다. 한쪽을 실제로 빼 보면 어떻게 될까요?",
        },
      },
      {
        keyword: "패시브 헬스 체크",
        title: "한쪽이 빠지면 남은 쪽이 다 받기",
        scene: "lose-one",
        body: [
          "오픈 소스 nginx에서 주기적인 [헬스 체크](health-check)는 상용 구독 기능입니다. 대신 실제 요청의 실패로 서버를 뺍니다(**패시브 헬스 체크**). fail_timeout 안에 max_fails번 실패한 서버는 fail_timeout 동안 빠지고, 한 서버와 통신하다 실패한 요청은 다음 서버로 넘어갑니다.",
          "이 장면은 6초에 b2의 백엔드 프로세스를 죽인 기록입니다. nginx가 b2에 연결하다 거절당한 1건은 b1으로 넘어가, 실패한 요청은 0건이었습니다. b1의 이용률은 30%에서 약 60%로 올랐고, 지연 중앙값은 약 12ms로 그대로였습니다.",
        ],
        note: {
          kind: "limit",
          text: "남은 쪽에 여유가 있어 버텼습니다. 두 쪽이 평소에 절반 넘게 일하고 있었다면 어떨까요?",
        },
      },
      {
        keyword: "정적 안정성",
        title: "남은 쪽이 감당할 만큼 비워 두기",
        scene: "overload",
        body: [
          "이 장면은 같은 구성에 초당 120건을 보낸 기록입니다. 두 쪽이 60%씩 일하다 b2가 빠지자, 이 항목의 TypeScript 코드는 남은 b1의 이용률을 120%로 계산했습니다. 지연 중앙값이 약 12ms에서 81ms로 올랐고, nginx가 b1에 연결하다 proxy_connect_timeout(1초)을 28번 넘겼습니다. 연결 시간 초과는 b1에 요청이 밀린 탓으로 보이지만, 이 기록은 그 원인을 따로 재지 않았습니다. max_fails=1이라 nginx는 b1마저 fail_timeout(10초) 동안 빼고, 기록이 끝날 때까지 요청 858건이 no live upstreams로 실패했습니다.",
          "**정적 안정성**은 의존 대상이 망가져도 새 용량을 띄우지 않고 그대로 일하는 설계입니다. Amazon은 가용 영역 세 곳을 쓸 때 50%를 더 프로비저닝해, 한 곳이 망가져도 새 EC2 인스턴스 없이 버팁니다. 두 쪽이라면 각 쪽이 평소 절반 아래로 일해야, 한쪽이 빠져도 남은 쪽이 100%를 넘지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "대기 쪽을 놀리지 않으려고 액티브-액티브를 골라도, 각 쪽에 절반의 여유를 남겨야 합니다. 요청이 아니라 쓰기를 두 쪽이 받으면 또 다른 문제가 생깁니다. 두 쪽이 같은 행을 동시에 고치면 어떻게 될까요?",
        },
      },
      {
        keyword: "쓰기 충돌",
        title: "같은 행을 두 쪽에서 고치기",
        scene: "same-key",
        body: [
          "두 쪽이 각자 쓰기를 받고 서로에게 복제하면, 같은 데이터를 동시에 고치는 **쓰기 충돌**이 생깁니다. AWS는 active/active에서 각 리전에 들어오는 쓰기의 일관성을 어떻게 다룰지 설계해야 한다고 설명합니다.",
          "이 장면은 PostgreSQL 17.12 두 대(a, b)가 origin = none으로 서로를 구독하는 논리 복제 기록입니다. 두 구독을 잠시 멈춘 사이 a는 owner를 'a'로, b는 'b'로 바꿨습니다. 구독을 다시 켜자 a에는 'b', b에는 'a'가 남아 두 쪽이 갈라졌습니다. PostgreSQL 논리 복제는 구독 쪽에서 바뀐 행이라도 들어온 변경을 그대로 적용합니다.",
          "카운터도 같습니다. 복제가 도는 동안 두 쪽이 같은 행에 n = n + 1을 200번씩 실행하자, 400번이 모두 성공했지만 두 쪽 모두 214로 끝났습니다.",
        ],
        note: {
          kind: "limit",
          text: "DynamoDB global tables의 MREC 모드는 같은 항목을 여러 리전에서 동시에 고치면 내부 타임스탬프가 가장 늦은 쓰기를 남깁니다(last writer wins). 복제본은 한 값으로 모이지만 나머지 쓰기는 사라집니다. 그렇다면 키마다 쓰기를 받는 쪽을 하나로 정하면 어떨까요?",
        },
      },
      {
        keyword: "쓰기 분할",
        title: "키마다 쓰기를 받는 쪽 정하기",
        scene: "home",
        body: [
          "AWS는 사용자 ID 같은 파티션 키로 쓰기를 한 리전에 배정해 쓰기 충돌을 피하는 방식을 **쓰기 분할**(write partitioned)이라고 부릅니다. 읽기는 어느 쪽에서나 받고, 키마다 쓰기는 정해진 한 쪽에서만 받습니다.",
          "이 장면에서 이 항목의 homeSide 함수가 user:1을 b에, user:2를 a에 배정했습니다. 두 클라이언트가 두 키를 100번씩 늘리며 쓰기를 각 키의 홈으로 보내자, 두 쪽 모두 두 키가 200으로 끝났습니다. 앞 장에서 두 쪽이 함께 쓴 counter는 400번 중 214만 남았습니다.",
          "같은 키를 여러 곳에서 써야 한다면 값을 합치는 방법을 바꿉니다. **CRDT**는 어느 순서로 합쳐도 같은 결과가 나오게 해 동시 쓰기를 충돌 없이 합칩니다.",
        ],
        note: {
          kind: "cost",
          text: "키의 홈이 먼 리전에 있으면 그 키의 쓰기는 그 리전까지 다녀옵니다. 모든 쓰기가 다른 리전의 확인을 받게 하면 어떨까요?",
        },
      },
      {
        keyword: "리전 간 지연",
        title: "먼 리전의 확인 기다리기",
        scene: "latency",
        body: [
          "쓰기가 다른 리전의 확인을 기다리면 충돌은 막지만, 쓰기마다 **리전 간 지연**이 붙습니다. DynamoDB global tables의 MRSC 모드는 쓰기가 성공을 돌려주기 전에 다른 리전 하나 이상에 동기로 복제합니다. 다른 리전에서 고치는 중인 항목을 쓰면 ReplicatedWriteConflictException으로 실패합니다.",
          "AWS는 MRSC의 쓰기 지연이 MREC보다 크고, 참여 리전 사이 왕복 지연이 클수록 요청 지연도 커질 수 있다고 설명합니다. 이 시뮬레이션에서 로컬 커밋이 2ms, 리전 간 왕복이 70ms라면, 비동기로 복제하는 쓰기는 2ms에, 다른 리전의 확인을 기다리는 쓰기는 72ms에 끝납니다.",
          "얻는 것은 잃는 데이터의 범위입니다. MREC의 RPO는 복제본 사이의 [복제 지연](replication-lag)과 같고, MRSC는 RPO 0을 지원합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Load balancer",
        gloss: "The component in front that takes requests and spreads them over several servers.",
      },
      {
        term: "Passive health check",
        gloss:
          "Taking a server out by counting failed real requests, without sending probes of its own.",
      },
      {
        term: "Static stability",
        gloss:
          "A design that keeps working on the resources it has when a dependency is impaired, without launching new capacity.",
        slug: "static-stability",
      },
      {
        term: "Write conflict",
        gloss:
          "Two places change the same data at the same time, and replication has to decide which value stays.",
      },
      {
        term: "Write partitioned",
        gloss:
          "Each key, such as a user ID, gets one place that takes its writes, so writes do not conflict.",
      },
      {
        term: "CRDT",
        gloss:
          "A data structure that merges to the same result in any order, so concurrent writes merge without conflict.",
        slug: "crdt",
      },
      {
        term: "Cross-region latency",
        gloss:
          "The time for one round trip between distant regions. Every write that waits for another region pays it.",
      },
    ],
    chapters: [
      {
        keyword: "Load balancer",
        title: "Split requests between two sides",
        scene: "split",
        body: [
          "Unlike [active-passive](active-passive), where the standby rests until it takes over, active-active has several sides take requests at the same time. A **load balancer** in front splits them; nginx uses weighted round robin by default. AWS says [multi-site active/active](disaster-recovery-strategies) serves traffic from all regions to which it is deployed.",
          "This scene records nginx 1.29.3 in front of two backends (b1, b2) at 60 requests a second. Each request costs 10 ms of CPU, so one backend tops out at about 100 a second. Each side took half, ran at 30% utilization, and the median latency was about 12 ms.",
        ],
        note: {
          kind: "limit",
          text: "When a side drops out, the others must take its share. AWS says there is no such thing as failover in multi-site active/active; testing should ask whether traffic is routed away from a lost Region and whether the other Regions can handle all the traffic. What happens when one side really drops out?",
        },
      },
      {
        keyword: "Passive health check",
        title: "One side drops out and the other takes everything",
        scene: "lose-one",
        body: [
          "In open source nginx, periodic [health checks](health-check) are part of the commercial subscription. Instead, real request failures take a server out (a **passive health check**). A server with max_fails failed attempts within fail_timeout is considered unavailable for fail_timeout, and a request that fails on one server is passed to the next.",
          "This scene records the backend process in b2 killed at 6 s. The 1 connection b2 refused was passed to b1, so 0 requests failed. b1's utilization rose from 30% to about 60%, and the median latency stayed at about 12 ms.",
        ],
        note: {
          kind: "limit",
          text: "The survivor had room to spare. What if both sides had been running at more than half?",
        },
      },
      {
        keyword: "Static stability",
        title: "Keep enough room for the survivor",
        scene: "overload",
        body: [
          "This scene records the same setup at 120 requests a second. Both sides ran at 60%; when b2 dropped out, this entry's TypeScript code put the survivor b1 at 120%. The median latency rose from about 12 ms to 81 ms, and nginx hit proxy_connect_timeout (1 s) 28 times connecting to b1. The timeouts likely came from requests piling up on b1, but this recording did not measure their cause. With max_fails=1, nginx took b1 out too for fail_timeout (10 s), and 858 requests failed with no live upstreams for the rest of the run.",
          "**Static stability** means the system keeps working when a dependency is impaired, without launching new capacity. Amazon overprovisions by 50 percent when it uses three Availability Zones, so it keeps going without new EC2 instances if one is impaired. With two sides, each must run below half so the survivor stays under 100% when the other drops out.",
        ],
        note: {
          kind: "cost",
          text: "Even when you choose active-active so no side sits idle, each side must keep half its capacity free. And when both sides take writes, not just requests, another problem appears. What happens when both change the same row at once?",
        },
      },
      {
        keyword: "Write conflict",
        title: "Both sides change the same row",
        scene: "same-key",
        body: [
          "When each side takes writes and replicates them to the other, changing the same data at the same time is a **write conflict**. AWS says the difference with active/active is designing how data consistency with writes to each active Region is handled.",
          "This scene records two PostgreSQL 17.12 servers (a, b) that subscribe to each other with logical replication and origin = none. With both subscriptions paused, a set owner to 'a' and b set it to 'b'. Once the subscriptions resumed, a held 'b' and b held 'a': the sides diverged. PostgreSQL logical replication applies incoming changes even if the row was changed locally on the subscriber.",
          "Counters behave the same way. With replication running, each side ran n = n + 1 on the same row 200 times; all 400 succeeded, and both sides ended at 214.",
        ],
        note: {
          kind: "limit",
          text: "DynamoDB global tables in MREC mode keep the write with the latest internal timestamp when the same item is modified in several Regions at once (last writer wins). The replicas converge on one value, and the other writes are gone. So what if each key had one side that takes its writes?",
        },
      },
      {
        keyword: "Write partitioned",
        title: "Give each key one side for its writes",
        scene: "home",
        body: [
          "AWS calls assigning writes to a specific Region by a partition key, such as user ID, to avoid write conflicts a **write partitioned** strategy. Reads are served anywhere; each key's writes go to one side only.",
          "In this scene this entry's homeSide function put user:1 on b and user:2 on a. Two clients each incremented both keys 100 times and sent every write to the key's home; both keys ended at 200 on both sides. The counter both sides wrote in the previous chapter kept 214 of 400.",
          "When the same key must be written in several places, change how values merge. A **CRDT** merges to the same result in any order, so concurrent writes merge without conflict.",
        ],
        note: {
          kind: "cost",
          text: "When a key's home is in a distant region, its writes travel there and back. What if every write were confirmed by another region?",
        },
      },
      {
        keyword: "Cross-region latency",
        title: "Wait for a distant region to confirm",
        scene: "latency",
        body: [
          "A write that waits for another region avoids conflicts, and every such write pays **cross-region latency**. DynamoDB global tables in MRSC mode replicate a change synchronously to at least one other Region before the write returns. A write to an item already being modified in another Region fails with ReplicatedWriteConflictException.",
          "AWS says MRSC has higher write latency than MREC, and greater round-trip latency between the Regions can increase request latency. In this simulation, with a 2 ms local commit and a 70 ms round trip between regions, an asynchronously replicated write finishes at 2 ms and a write confirmed by another region at 72 ms.",
          "What it buys is the data at risk. MREC has an RPO equal to the [replication delay](replication-lag) between replicas; MRSC supports an RPO of zero.",
        ],
      },
    ],
  },
};
