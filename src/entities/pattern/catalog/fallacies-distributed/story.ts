import type { SceneId } from "@/entities/pattern/catalog/fallacies-distributed/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/fallacies-distributed.tsv
// 수치는 research/verify/fallacies-distributed에서 go test로 돌린 시뮬레이션 기록입니다
// (가짜 네트워크, 시드 1, 실행마다 호출 1,000번, 가상 시계). 장면은 호출 다섯 개의 메시지 운명을 정해 둔 같은 모델입니다.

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
        term: "여덟 가지 오류",
        gloss:
          "분산 시스템 설계자가 하기 쉬운 잘못된 가정 여덟 가지로, Peter Deutsch가 일곱 가지를 적고 James Gosling이 하나를 더했습니다.",
      },
      {
        term: "네트워크는 믿을 만하다",
        gloss: "보낸 메시지와 호출이 언제나 도착한다는 첫 번째 가정입니다.",
      },
      {
        term: "타임아웃",
        gloss: "응답을 기다리는 시간에 상한을 두어 응답이 없을 때 호출을 끝내는 방법입니다.",
        slug: "timeout",
      },
      {
        term: "재시도",
        gloss: "실패한 요청을 다시 보내 일시적인 실패를 넘기는 방법입니다.",
        slug: "retry",
      },
      {
        term: "멱등 키",
        gloss:
          "요청마다 붙이는 고유한 값으로, 서버는 같은 키의 재요청에 처음 결과를 돌려주고 다시 처리하지 않습니다.",
        slug: "idempotency-key",
      },
      {
        term: "지연은 0이다",
        gloss: "원격 호출이 로컬 호출만큼 빠르다는 두 번째 가정입니다.",
      },
    ],
    chapters: [
      {
        keyword: "여덟 가지 오류",
        title: "원격 호출을 로컬 호출처럼 쓰기",
        scene: "assume",
        body: [
          "Arnon Rotem-Gal-Oz의 해설에 따르면 1994년 Sun의 Peter Deutsch가 분산 시스템 설계자가 하기 쉬운 잘못된 가정 일곱 가지를 적었고, 1997년 James Gosling이 하나를 더했습니다. 이 **여덟 가지 오류**는 네트워크는 믿을 만하다, 지연은 0이다, 대역폭은 무한하다, 네트워크는 안전하다, 토폴로지는 바뀌지 않는다, 관리자는 한 명이다, 전송 비용은 0이다, 네트워크는 동질적이다입니다.",
          "이 장면과 수치는 go test 안에서 돌린 시뮬레이션입니다. 클라이언트는 결제 요청을 보내고 응답이 올 때까지 기다리며, 타임아웃도 재시도도 없습니다. 가짜 네트워크가 메시지를 하나도 잃지 않으면 이 시뮬레이션에서 1,000번 호출이 모두 완료됐고 결제도 1,000번이었습니다. 응답 시간 중앙값은 49.91ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 클라이언트는 네트워크가 메시지를 잃지 않는다고 가정합니다. 메시지 2%가 사라지면 어떻게 될까요?",
        },
      },
      {
        keyword: "네트워크는 믿을 만하다",
        title: "응답이 오지 않으면 끝없이 기다리기",
        scene: "naive",
        body: [
          "Rotem-Gal-Oz는 정전, 발에 걸린 네트워크 케이블, 소프트웨어 장애를 들어 첫 번째 가정이 틀렸다고 씁니다. Kingsbury와 Bailis가 정리한 Microsoft Research와 토론토 대학의 연구에서는 데이터센터에서 하루 평균 장치 5.2개와 링크 40.8개가 고장 났습니다. 노드끼리 서로 닿지 못하게 되는 이런 사건이 [네트워크 파티션](network-partition)입니다.",
          "같은 클라이언트를 메시지를 방향마다 2% 잃는 네트워크에 두면 이 시뮬레이션에서 1,000번 중 962번만 완료됐고 38번은 응답을 끝없이 기다렸습니다. 그중 17번은 서버가 이미 결제한 뒤 응답만 사라진 경우입니다. gRPC 서비스 설정 정의는 설정과 애플리케이션 어느 쪽도 [타임아웃을 정하지 않으면](no-timeout) 요청에 기한이 없다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "응답이 오지 않는 호출이 끝나지 않고, 클라이언트는 결제가 됐는지도 모릅니다. 기다림에 상한을 두고 실패하면 다시 보내면 어떨까요? 이 아이디어가 **타임아웃**과 **재시도**입니다.",
        },
      },
      {
        keyword: "타임아웃과 재시도",
        title: "기다림에 상한을 두고 다시 보내기",
        scene: "retry",
        body: [
          "클라이언트가 시도마다 100ms를 기다리고, 실패하면 100ms에서 시작해 두 배씩 늘린 간격을 두고 다시 보내, 처음 시도를 포함해 최대 4번까지 시도하게 했습니다. 간격을 이렇게 늘리는 방식이 [지수 백오프](exponential-backoff)입니다. 최대 시도 횟수, 백오프 설정(100ms, 두 배, 최대 1초), 전체 기한 1.5초는 이 항목의 gRPC 서비스 설정 예제와 같고, gRPC도 기한을 모든 시도에 걸쳐 적용합니다. 다만 gRPC는 간격에 무작위 값을 섞고, retryableStatusCodes에 적은 상태 코드를 받았을 때만 다시 보냅니다. 시도마다 100ms를 기다리고 응답이 없으면 다시 보내는 동작은 이 모델의 것입니다.",
          "이 시뮬레이션에서 1,000번이 모두 완료됐고 시도는 1,040번이었습니다. 결제는 1,019번으로, 19번은 같은 호출이 두 번 결제한 것입니다. 서버가 처리한 뒤 응답만 사라진 요청을 클라이언트가 다시 보냈기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "Stripe는 결제 API를 실수로 두 번 부르면 고객에게 두 번 청구된다고 씁니다. 다시 보낸 요청이 처음 요청과 같다는 것을 서버가 알 수 있다면 어떨까요?",
        },
      },
      {
        keyword: "멱등 키",
        title: "같은 키의 재요청은 한 번만 처리하기",
        scene: "idempotent",
        body: [
          "Stripe API에서는 클라이언트가 요청마다 고유한 값을 Idempotency-Key 헤더에 담아 보내고, 서버는 이 값으로 요청 상태를 찾아 이미 성공한 요청이면 저장해 둔 결과를 돌려줍니다. 이 값이 **멱등 키**입니다. AWS Builders' Library는 부수 효과가 있는 API는 멱등성을 제공하지 않으면 재시도하기에 안전하지 않다고 씁니다.",
          "같은 재시도 클라이언트가 호출마다 키를 붙이자 이 시뮬레이션에서 결제가 1,000번, 중복 결제가 0번이었습니다. 시도는 1,040번으로 그대로였습니다.",
        ],
        note: {
          kind: "cost",
          text: "이 시뮬레이션에서 완료된 호출의 응답 시간 99번째 백분위수가 58.68ms에서 252.46ms로 늘었습니다. AWS는 다섯 층이 각각 세 번씩 재시도하면 데이터베이스 부하가 243배가 된다고 씁니다. 지연이 드러나는 곳은 재시도만이 아닙니다. 호출 횟수는 어떨까요?",
        },
      },
      {
        keyword: "지연은 0이다",
        title: "호출 횟수와 보낼 양을 함께 따지기",
        scene: "latency",
        body: [
          "Rotem-Gal-Oz는 지연이 0이라고 가정하면 원격 객체를 로컬 객체처럼 [잘게 자주 부르게](chatty-io) 된다고 씁니다. 그가 인용한 Ingo Rammer의 글은 빛의 속도 때문에 유럽과 미국 사이 왕복에 최소 30ms가 걸린다고 적습니다. 그는 호출 수를 줄이고 호출마다 많은 데이터를 옮기라고 권하면서, 대역폭이 무한하지 않다는 사실이 이 권고와 균형을 이룬다고 봅니다.",
          "항목 100개(항목당 2KB)를 가져올 때 이 시뮬레이션의 LAN 모델(편도 0.25ms, 1Gbit/s)은 100번 호출에 51.80ms, 한 번 호출에 2.14ms가 걸렸습니다. WAN 모델(편도 20ms, 10Mbit/s)에서는 4,179.84ms와 204.00ms였습니다. 필요 없는 항목까지 10,000개를 한 번에 가져오면 WAN 모델에서 16,424.16ms로, 100번 호출보다 느렸습니다.",
          "나머지 다섯 가정(보안, 토폴로지, 관리자, 전송 비용, 동질성)은 이 시뮬레이션에 넣지 않았습니다. Rotem-Gal-Oz는 전송 비용에 직렬화에 드는 자원과 지연, 네트워크를 사고 운영하는 돈이 모두 들어간다고 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Eight fallacies",
        gloss:
          "Eight false assumptions that designers of distributed systems are likely to make; Peter Deutsch drafted seven and James Gosling added one.",
      },
      {
        term: "The network is reliable",
        gloss: "The first assumption: every message and call sent over the wire arrives.",
      },
      {
        term: "Timeout",
        gloss:
          "An upper bound on how long a caller waits for a reply, which ends a call that gets none.",
        slug: "timeout",
      },
      {
        term: "Retry",
        gloss: "Sending a failed request again to get past a transient failure.",
        slug: "retry",
      },
      {
        term: "Idempotency key",
        gloss:
          "A unique value sent with each request; the server answers a repeat of the same key with the first result instead of processing it again.",
        slug: "idempotency-key",
      },
      {
        term: "Latency is zero",
        gloss: "The second assumption: a remote call is as fast as a local one.",
      },
    ],
    chapters: [
      {
        keyword: "Eight fallacies",
        title: "Call a remote service as if it were local",
        scene: "assume",
        body: [
          "According to Arnon Rotem-Gal-Oz, Peter Deutsch, a Sun fellow at the time, drafted in 1994 seven assumptions that architects and designers of distributed systems are likely to make, and James Gosling added another in 1997. The **eight fallacies** are: the network is reliable, latency is zero, bandwidth is infinite, the network is secure, topology doesn't change, there is one administrator, transport cost is zero, and the network is homogeneous.",
          "This scene and its numbers are a simulation run inside go test. The client sends a charge request and waits for the reply, with no timeout and no retry. When the fake network loses nothing, in this simulation all 1,000 calls completed and the card was charged 1,000 times. The median response time was 49.91 ms.",
        ],
        note: {
          kind: "limit",
          text: "This client assumes that the network loses nothing. What happens when 2% of the messages disappear?",
        },
      },
      {
        keyword: "The network is reliable",
        title: "Wait forever when no reply comes",
        scene: "naive",
        body: [
          "Rotem-Gal-Oz names power failures, someone tripping on the network cord, and failing software as reasons the first assumption is false. In the Microsoft Research and University of Toronto study that Kingsbury and Bailis summarize, data centers saw an average of 5.2 device failures and 40.8 link failures per day. Nodes cut off from each other like this are a [network partition](network-partition).",
          "With the same client on a network that loses 2% of the messages in each direction, in this simulation only 962 of 1,000 calls completed and 38 waited forever for a reply. In 17 of them the server had already charged the card and only the reply was lost. The gRPC service config definition says that if [neither the config nor the application sets a timeout](no-timeout), the request has no deadline.",
        ],
        note: {
          kind: "limit",
          text: "A call without a reply never ends, and the client does not know whether the card was charged. What if the wait had an upper bound and a failed call were sent again? That is the idea of a **timeout** and a **retry**.",
        },
      },
      {
        keyword: "Timeout and retry",
        title: "Bound the wait and send again",
        scene: "retry",
        body: [
          "The client now waits 100 ms per attempt and on failure sends again, up to 4 attempts, with gaps that start at 100 ms and double each time. Growing the gaps this way is [exponential backoff](exponential-backoff). The maximum attempts, the backoff settings (100 ms, doubling, at most 1 s) and the overall deadline of 1.5 s match this entry's gRPC service config example, and gRPC also applies the deadline across all attempts. gRPC, however, randomizes the gaps and retries only on a status code listed in retryableStatusCodes. Waiting 100 ms per attempt and sending again when no reply comes is this model's own behavior.",
          "In this simulation all 1,000 calls completed in 1,040 attempts. The card was charged 1,019 times: 19 calls charged twice. The client sent again requests that the server had processed and whose reply alone was lost.",
        ],
        note: {
          kind: "limit",
          text: "Stripe writes that accidentally calling a charge API twice double-charges the customer. What if the server could tell that a request sent again is the same request?",
        },
      },
      {
        keyword: "Idempotency key",
        title: "Process a repeated key only once",
        scene: "idempotent",
        body: [
          "In the Stripe API the client sends a unique value with each request in the Idempotency-Key header, and the server correlates it with the state of the request and replies with the cached result of a request that already succeeded. That value is an **idempotency key**. The AWS Builders' Library writes that APIs with side effects aren't safe to retry unless they provide idempotency.",
          "With a key on every call, the same retrying client in this simulation charged the card 1,000 times, with 0 duplicate charges. It still took 1,040 attempts.",
        ],
        note: {
          kind: "cost",
          text: "In this simulation the 99th percentile response time of completed calls rose from 58.68 ms to 252.46 ms. AWS writes that if each of five layers retries three times, the load on the database grows 243 times. Retries are not the only place latency shows. What about the number of calls?",
        },
      },
      {
        keyword: "Latency is zero",
        title: "Weigh the number of calls against the bytes",
        scene: "latency",
        body: [
          "Rotem-Gal-Oz writes that assuming zero latency tempts you to make [many fine-grained calls](chatty-io) to objects that are actually remote. The Ingo Rammer post he quotes says that the speed of light makes a ping from Europe to the US and back take at least 30 milliseconds. He advises making as few calls as possible and moving as much data as possible in each, and finds that bandwidth not being infinite balances that advice.",
          "Fetching 100 items of 2 KB, the LAN model in this simulation (0.25 ms one way, 1 Gbit/s) took 51.80 ms in 100 calls and 2.14 ms in one call. The WAN model (20 ms one way, 10 Mbit/s) took 4,179.84 ms and 204.00 ms. Fetching all 10,000 items in one call, though only 100 were needed, took 16,424.16 ms on the WAN model, slower than the 100 calls.",
          "The other five assumptions (security, topology, administrators, transport cost and homogeneity) are not in this simulation. Rotem-Gal-Oz counts in transport cost both the resources and latency of marshaling data onto the wire and the money for buying and running the network.",
        ],
      },
    ],
  },
};
