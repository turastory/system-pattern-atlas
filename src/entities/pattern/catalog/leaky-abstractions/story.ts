import type { SceneId } from "@/entities/pattern/catalog/leaky-abstractions/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/leaky-abstractions.tsv
// 1, 2장 수치는 snippets/leaky-abstractions/reliableStream.ts 모델의 시뮬레이션(시드 1, 메시지 1,000개)이고,
// 3, 4장 수치는 research/verify/leaky-abstractions에서 한 머신으로 기록한 로컬 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The scene the chapter's animation plays. */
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
        term: "재전송",
        gloss: "확인 응답이 제때 오지 않은 데이터를 다시 보내는 일입니다.",
      },
      {
        term: "새는 추상화",
        gloss: "감추려던 아래 구현의 세부가 성능이나 실패로 드러나는 추상화입니다.",
      },
      {
        term: "순회 방향",
        gloss: "배열 원소를 읽는 순서로, 결과는 같아도 메모리 접근 패턴이 달라집니다.",
      },
      {
        term: "실행 계획",
        gloss:
          "DB가 질의 하나를 어떤 순서와 방법(인덱스 탐색, 전체 스캔)으로 실행할지 정한 것입니다.",
        slug: "query-execution-plan",
      },
      {
        term: "새는 추상화의 법칙",
        gloss: "사소하지 않은 모든 추상화는 어느 정도 샌다는 Joel Spolsky의 법칙입니다.",
      },
    ],
    chapters: [
      {
        keyword: "재전송",
        title: "믿을 수 없는 링크 위에 믿을 수 있는 스트림 쌓기",
        scene: "stream",
        body: [
          "Joel Spolsky는 2002년 글에서 TCP를 예로 듭니다. TCP는 신뢰할 수 없는 IP만으로 데이터를 믿을 수 있게 보내고, 그는 TCP로 보낸 메시지는 도착하며 깨지지 않는다고 먼저 설명합니다. 그는 추상화를 덮개 아래에서 일어나는 훨씬 복잡한 일을 단순하게 만든 것이라고 정의합니다.",
          "이 장면과 수치는 이 항목의 TypeScript 모델로 돌린 시뮬레이션입니다. TCP가 아니라 확인 응답이 올 때까지 기다리는 단순 모델로, 데이터나 확인 응답이 사라지면 200ms부터 두 배씩 늘린 시간을 기다린 뒤 **재전송**합니다. 패킷 10%를 잃는 링크(편도 20ms)에 메시지 1,000개를 보내자 이 시뮬레이션에서 1,000개 모두 확인됐고, 받은 순서도 보낸 순서와 같았습니다. 재전송은 256번이었고, 받는 쪽은 이미 받은 사본 120개를 버렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "애플리케이션은 손실을 하나도 보지 못했습니다. 그렇다면 잃어버린 패킷은 어디에 흔적을 남겼을까요?",
        },
      },
      {
        keyword: "새는 추상화",
        title: "잃어버린 패킷이 지연과 끊김으로 드러나기",
        scene: "loss",
        body: [
          "같은 모델에서 손실률만 바꾸면 이 시뮬레이션에서 응답 시간 99번째 백분위수가 손실 0%에서 40ms, 1%에서 240ms, 10%에서 640ms였습니다. 10%에서 가장 느린 메시지는 3,040ms가 걸렸습니다. 손실 20%에서는 429개를 확인한 뒤 430번째 메시지에서 재전송 6번을 다 쓰고 스트림을 포기했고, 손실 100%에서는 첫 메시지부터 포기했습니다.",
          "Spolsky는 애완 뱀이 네트워크 케이블을 끊으면 TCP도 어쩔 수 없어 메시지가 도착하지 않고, 과부하 걸린 허브에 연결되면 IP 패킷 일부만 지나가 TCP는 동작하지만 모든 것이 아주 느려진다고 씁니다. TCP가 메시지 도착을 보장한다는 앞의 말은 사실이 아니며, 이것이 그가 말하는 **새는 추상화**입니다. 그의 법칙은 사소하지 않은 모든 추상화는 어느 정도 샌다는 것입니다.",
        ],
        note: {
          kind: "limit",
          text: "네트워크처럼 실패가 잦은 곳만의 일일까요? 메모리를 읽는 순서처럼 아무것도 실패하지 않는 곳은 어떨까요?",
        },
      },
      {
        keyword: "순회 방향",
        title: "같은 합을 다른 순서로 읽기",
        scene: "array",
        body: [
          "Spolsky는 큰 2차원 배열을 가로로 도는지 세로로 도는지에 따라 성능이 크게 달라질 수 있고, 한쪽 방향이 페이지 폴트를 훨씬 많이 일으킬 수 있다고 씁니다. 그는 가상 메모리 때문에 평평한 주소 공간도 추상화일 뿐이고, 페이지 폴트가 나면 샌다고 설명합니다.",
          "이 수치는 한 머신에서 기록한 로컬 실행입니다. Apple M4 Pro에서 Go로 n x n int64 행렬을 한 슬라이스에 행 단위로 담고, 행 방향과 열 방향으로 합을 구했습니다. go test -bench를 다섯 번 돌린 중앙값이고, 다른 작업이 같은 머신(14코어)을 쓰고 있어 1분 부하 평균이 시작할 때 24.37, 끝날 때 28.56이었습니다. 두 순서의 합은 같았고, 걸린 시간은 256 x 256(0.5MiB)에서 25.7µs와 51.8µs, 1024 x 1024(8MiB)에서 415.3µs와 1,456.0µs, 4096 x 4096(128MiB)에서 6,864.8µs와 74,995.5µs로 10.92배 차이였습니다.",
          "Drepper는 1000 x 1000 행렬 곱에서 두 번째 행렬을 열 방향으로 읽으면 열마다 1000번의 비순차 접근이 생긴다고 설명하고, 전치한 사본을 순서대로 읽게 바꿔 76.6% 빨라졌다고 보고합니다. 이 기록은 캐시 미스나 페이지 폴트를 따로 재지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "선언형 언어라면 어떨까요? 무엇을 원하는지만 쓰면 어떻게 가져올지는 DB가 알아서 정하지 않을까요?",
        },
      },
      {
        keyword: "실행 계획",
        title: "같은 질의를 다른 계획으로 풀기",
        scene: "sql",
        body: [
          "Spolsky는 SQL이 데이터를 얻는 절차를 감추려 하지만 논리적으로 같은 질의가 수천 배 느릴 수 있다고 쓰고, 어떤 DB에서는 where a=b and b=c and a=c가 where a=b and b=c보다 빠르다는 예를 듭니다. SQLite 문서는 열 이름 앞의 단항 +가 바이트코드를 만들지 않는 무연산이지만, 그 조건이 인덱스를 쓰지 못하게 막는다고 적습니다.",
          "같은 머신의 로컬 실행에서 SQLite 3.53.4(Node.js 24.21.0의 node:sqlite)에 주문 100,000행을 넣고 고객 한 명의 주문을 찾았습니다. customer_id = ?의 **실행 계획**은 SEARCH orders USING INDEX orders_customer였고 0.0514ms가 걸렸습니다. +customer_id = ?는 SCAN orders였고 2.5318ms가 걸렸습니다. 두 질의는 같은 100행을 돌려줬습니다.",
          "ORM이 감춘 질의 수도 같은 식으로 드러납니다. Rails 가이드의 [N+1 쿼리](n-plus-one) 예에서 책 10권의 저자를 읽는 코드는 11번 질의하고, includes로 바꾸면 2번 질의합니다.",
        ],
        note: {
          kind: "limit",
          text: "세 경우 모두 결과는 맞았고 비용만 달랐습니다. 그렇다면 추상화를 쓰지 말아야 할까요?",
        },
      },
      {
        keyword: "새는 추상화의 법칙",
        title: "추상화를 쓰되 아래층을 배우기",
        scene: "summary",
        body: [
          "Spolsky의 결론은 추상화가 일하는 시간은 줄여 주지만 배우는 시간은 줄여 주지 않는다는 것입니다. 그는 새는 곳을 제대로 다루는 유일한 방법이 추상화가 어떻게 동작하는지 배우는 것이라고 씁니다. 같은 글에서 그는 추상화 덕분에 새로운 수준의 복잡성을 다룰 수 있게 됐다고도 씁니다.",
          "**새는 추상화의 법칙**은 추상화를 쓰지 말라는 말이 아닙니다. 사소하지 않은 추상화에 대한 법칙이고, 어느 정도 샌다는 말처럼 새는 양은 다릅니다. Spolsky는 추상화가 실패하며 조금일 때도 많을 때도 있다고 씁니다. 이 항목의 실행에서는 결과가 맞은 채 비용으로 샜고, 손실이 큰 링크에서는 스트림 자체가 끊겼습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Retransmission",
        gloss: "Sending data again when its acknowledgement does not come back in time.",
      },
      {
        term: "Leaky abstraction",
        gloss:
          "An abstraction whose hidden implementation details show through as performance or failures.",
      },
      {
        term: "Traversal order",
        gloss:
          "The order in which array elements are read; the result is the same, the memory access pattern is not.",
      },
      {
        term: "Execution plan",
        gloss:
          "The order and methods (an index search, a full scan) a database picks to run one query.",
        slug: "query-execution-plan",
      },
      {
        term: "Law of Leaky Abstractions",
        gloss: "Joel Spolsky's law: all non-trivial abstractions, to some degree, are leaky.",
      },
    ],
    chapters: [
      {
        keyword: "Retransmission",
        title: "Build a reliable stream on an unreliable link",
        scene: "stream",
        body: [
          "Joel Spolsky's 2002 essay starts from TCP, which transmits data reliably using only unreliable IP; he first explains that a message sent with TCP will arrive and won't be garbled or corrupted. He defines an abstraction as a simplification of something much more complicated that is going on under the covers.",
          "This scene and its numbers are a simulation of this entry's TypeScript model. It is not TCP but a simple model that waits for each acknowledgement: when the data or the acknowledgement is lost, it waits 200 ms, doubling each time, and then sends again, a **retransmission**. Sending 1,000 messages over a link that loses 10% of the packets (20 ms one way), in this simulation all 1,000 were acknowledged and received in the order sent. There were 256 retransmissions, and the receiver dropped 120 copies it already had.",
        ],
        note: {
          kind: "limit",
          text: "The application saw none of the loss. So where did the lost packets leave a trace?",
        },
      },
      {
        keyword: "Leaky abstraction",
        title: "Lost packets show up as latency and broken streams",
        scene: "loss",
        body: [
          "Changing only the loss rate in the same model, in this simulation the 99th percentile latency was 40 ms at 0% loss, 240 ms at 1% and 640 ms at 10%. At 10% the slowest message took 3,040 ms. At 20% the stream acknowledged 429 messages, used up its 6 retransmissions on the 430th and gave up; at 100% it gave up on the first message.",
          "Spolsky writes that if your pet snake has chewed through the network cable, TCP can't do anything about it and your message doesn't arrive, and that behind an overloaded hub only some IP packets get through, so TCP will work but everything will be really slow. The earlier claim that TCP guarantees arrival is not true, and this is what he calls a **leaky abstraction**. His law: all non-trivial abstractions, to some degree, are leaky.",
        ],
        note: {
          kind: "limit",
          text: "Is this only true where failures are common, like networks? What about the order in which memory is read, where nothing fails?",
        },
      },
      {
        keyword: "Traversal order",
        title: "Read the same sum in another order",
        scene: "array",
        body: [
          "Spolsky writes that iterating over a large two-dimensional array can have radically different performance horizontally rather than vertically, and that one direction may cause vastly more page faults than the other. He explains that virtual memory makes the big flat address space just an abstraction, which leaks when there's a page fault.",
          "These numbers are a local run recorded on one machine. On an Apple M4 Pro, Go stored an n by n int64 matrix row after row in one slice and summed it along the rows and down the columns. The medians are from five go test -bench runs; other jobs were using the same 14-core machine (1-minute load average 24.37 at the start, 28.56 at the end). Both orders gave the same sum and took 25.7 and 51.8 µs at 256 by 256 (0.5 MiB), 415.3 and 1,456.0 µs at 1024 by 1024 (8 MiB), and 6,864.8 and 74,995.5 µs at 4096 by 4096 (128 MiB), a 10.92 times difference.",
          "Drepper explains that in a 1000 by 1000 matrix multiplication, reading the second matrix down its columns costs 1000 non-sequential accesses per column, and reports a 76.6% speed-up from reading a transposed copy in order. This record did not measure cache misses or page faults.",
        ],
        note: {
          kind: "limit",
          text: "What about a declarative language? If you only say what you want, doesn't the database decide how to get it?",
        },
      },
      {
        keyword: "Execution plan",
        title: "Run the same query with another plan",
        scene: "sql",
        body: [
          "Spolsky writes that SQL is meant to abstract away the procedural steps, yet some queries are thousands of times slower than logically equivalent ones; on some databases where a=b and b=c and a=c runs faster than where a=b and b=c. The SQLite documentation says that a unary + before a column name is a no-op that generates no byte code but prevents the term from constraining an index.",
          "In a local run on the same machine, SQLite 3.53.4 (node:sqlite in Node.js 24.21.0) held 100,000 orders and looked up one customer's orders. The **execution plan** for customer_id = ? was SEARCH orders USING INDEX orders_customer and took 0.0514 ms. For +customer_id = ? it was SCAN orders and took 2.5318 ms. Both queries returned the same 100 rows.",
          "The queries an ORM hides leak the same way. In the Rails guide's [N+1 query](n-plus-one) example, code that reads the authors of 10 books runs 11 queries, and 2 with includes.",
        ],
        note: {
          kind: "limit",
          text: "Every result was right; only the cost differed. Should we stop using abstractions, then?",
        },
      },
      {
        keyword: "Law of Leaky Abstractions",
        title: "Use the abstraction and learn the layer below",
        scene: "summary",
        body: [
          "Spolsky's conclusion is that abstractions save us time working, but they don't save us time learning. He writes that the only way to deal with the leaks competently is to learn about how the abstractions work. In the same essay he writes that abstractions allow us to deal with new orders of complexity in software development.",
          'The **Law of Leaky Abstractions** does not say to stop abstracting. It is about non-trivial abstractions, and as "to some degree" says, how much they leak varies. Spolsky writes that abstractions fail, sometimes a little, sometimes a lot. In this entry\'s runs the results stayed right and the leak was cost, while on a link with heavy loss the stream itself broke.',
        ],
      },
    ],
  },
};
