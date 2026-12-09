import type { SceneId } from "@/entities/pattern/catalog/retry-without-backoff/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/retry-without-backoff.tsv
// 수치는 research/verify/retry-without-backoff에서 go test로 돌린 시뮬레이션 기록입니다
// (초당 300요청, 처리 용량 초당 1,000, 큐 200, 시도당 100ms, 10ms 틱의 가상 시계, 시드 1).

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
        term: "즉시 재시도",
        gloss: "요청이 실패하면 기다리지 않고 바로 다시 보내는 재시도입니다.",
      },
      {
        term: "준안정 장애",
        gloss:
          "장애를 일으킨 계기가 사라져도 재시도 같은 유지 효과 때문에 나쁜 상태가 이어지는 장애입니다.",
        slug: "metastable-failure",
      },
      {
        term: "고정 간격 재시도",
        gloss: "실패할 때마다 같은 시간을 기다렸다 다시 보내는 재시도입니다.",
      },
      {
        term: "지수 백오프",
        gloss: "재시도 사이 대기 시간을 시도할 때마다 지수로 늘리고 보통 상한을 두는 방법입니다.",
        slug: "exponential-backoff",
      },
      {
        term: "지터",
        gloss: "백오프 대기 시간에 무작위 값을 더해 재시도를 시간에 흩는 방법입니다.",
        slug: "jitter",
      },
      {
        term: "재시도 할당량",
        gloss:
          "AWS SDK 표준 모드의 토큰 버킷으로, 재시도마다 토큰을 쓰고 토큰이 바닥나면 재시도하지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "즉시 재시도",
        title: "실패하면 곧바로 다시 보내기",
        scene: "blip",
        body: [
          "요청이 실패하면 기다리지 않고 바로 다시 보내는 재시도가 **즉시 재시도**입니다. Azure 아키텍처 센터의 재시도 폭주 안티패턴 예시에서도 요청이 실패하면 클라이언트가 곧바로 다시 시도하고 끝없이 반복합니다.",
          "이 항목의 장면과 수치는 go test 안에서 돌린 시뮬레이션이고, 한 머신에서 실행했습니다. 처리 용량이 초당 1,000개인 서버에 클라이언트가 초당 300개 요청을 보냅니다. 서버는 큐에 200개까지 쌓고 넘치면 바로 거절하며, 클라이언트는 시도마다 100ms를 기다리고 응답이 없으면 다시 보냅니다. 서버가 50ms 동안 모든 요청을 거절하자 이 시뮬레이션에서 요청 3,000개가 모두 완료됐고 시도는 3,045번이었습니다. 1.08초에 장애 전 상태로 돌아왔습니다.",
        ],
        note: {
          kind: "limit",
          text: "순간 장애에서는 곧바로 다시 보내도 문제가 드러나지 않습니다. 장애가 1초로 길어지면 어떻게 될까요?",
        },
      },
      {
        keyword: "준안정 장애",
        title: "장애가 끝나도 돌아오지 않는 서버",
        scene: "now",
        body: [
          "같은 클라이언트에 1초 장애를 주자 이 시뮬레이션에서 초당 시도가 최대 142,790번까지 올랐습니다. 처리 용량의 약 143배입니다. 실패한 요청이 쌓일수록 10ms마다 다시 보내는 요청도 늘어납니다. Marc Brooker는 재시도가 서버의 시간을 더 써서 성공 확률을 높이는 이기적인 행동이고, 과부하가 원인인 실패에서는 상황을 크게 악화시킨다고 씁니다.",
          "장애가 끝난 뒤에도 큐는 넘치는 시도로 가득 찼습니다. 큐에서 200ms를 기다린 시도는 클라이언트가 이미 포기한 것이라, 서버는 처리한 7,900개를 모두 버렸습니다. 10초 동안 요청 3,000개 중 400개만 완료됐고, 1,100개는 5초 기한을 넘겨 실패했고, 1,500개는 끝나지 않았습니다. Bronson 등은 계기가 사라져도 이어지는 이런 나쁜 상태를 **준안정 장애**라 부르고, 재시도를 가장 흔한 유지 효과로 꼽습니다. 이렇게 재시도가 불어나는 현상이 [재시도 폭주](retry-storm)입니다.",
        ],
        note: {
          kind: "limit",
          text: "곧바로 다시 보내면 실패한 요청마다 10ms에 한 번씩 시도가 생깁니다. 시도 사이에 100ms씩 쉬면 어떨까요?",
        },
      },
      {
        keyword: "고정 간격 재시도",
        title: "같은 간격으로 기다렸다 다시 보내기",
        scene: "fixed",
        body: [
          "실패하면 늘 100ms를 기다렸다 다시 보내게 했습니다. 이것이 **고정 간격 재시도**입니다. 이 시뮬레이션에서 초당 시도는 최대 14,500번으로 곧바로 재시도할 때의 약 10분의 1이었고, 전체 시도도 867,090번에서 86,596번으로 줄었습니다.",
          "그래도 장애가 끝났을 때 밀린 요청이 처리 용량보다 많아 큐가 다시 가득 찼고, 서버는 7,862개를 버렸습니다. 요청 438개만 완료됐고 10초까지 회복하지 못했습니다. Azure는 짧은 시간 안의 재시도는 서비스가 아직 회복하지 못했을 가능성이 높아 성공하기 어렵다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "간격이 고정이면 실패가 이어지는 동안에도 같은 빈도로 계속 보냅니다. 실패할 때마다 간격을 늘리면 어떨까요? 이 아이디어가 **지수 백오프**입니다.",
        },
      },
      {
        keyword: "지수 백오프",
        title: "간격을 지수로 늘리고 무작위로 흩기",
        scene: "jitter",
        body: [
          "Brooker는 곧바로 공격적으로 재시도하는 대신 시도 사이에 기다리는 것을 백오프라 하고, 가장 흔한 형태는 시도할 때마다 대기 시간을 지수로 늘리는 **지수 백오프**이며 보통 최대값으로 상한을 둔다고 씁니다. 같은 글은 과부하나 경합이 원인일 때 백오프만으로는 기대만큼 돕지 못하고, **지터**가 백오프에 무작위 값을 더해 재시도를 시간에 흩는다고 씁니다.",
          "n번째 재시도 전에 0과 min(1초, 20ms × 2^(n-1)) 사이의 무작위 시간을 기다리게 했습니다. AWS SDK 표준 모드도 random(0, 1) × min(20초, 기본 간격 × 2^재시도)만큼 기다립니다. 이 시뮬레이션에서 초당 시도는 최대 2,250번, 전체 시도는 4,733번이었습니다. 버린 처리는 0개였고, 요청 3,000개가 모두 완료됐고, 2.98초에 회복했습니다.",
        ],
        note: {
          kind: "cost",
          text: "기다리는 만큼 요청이 늦게 끝납니다. 이 시뮬레이션에서 서버는 2초에 돌아왔지만 밀린 요청은 0.98초 더 남았고, 완료된 요청 응답 시간의 99번째 백분위수는 1,360ms였습니다. 장애가 더 길어도 백오프만으로 충분할까요?",
        },
      },
      {
        keyword: "재시도 할당량",
        title: "재시도에 예산 두기",
        scene: "long",
        body: [
          "장애를 3초로 늘리자 같은 백오프와 지터로도 이 시뮬레이션에서 10초까지 회복하지 못했습니다. 초당 시도는 최대 4,730번, 전체 시도는 31,665번이었고, 서버는 5,848개를 버렸고, 완료는 452개였습니다. 이 시뮬레이션에서 상한 1초에 이른 클라이언트는 평균 0.5초마다 다시 보내므로, 밀린 요청이 많으면 재시도만으로 처리 용량을 넘습니다.",
          "Brooker는 [토큰 버킷](token-bucket)으로 재시도를 로컬에서 제한해 이 위험을 줄일 수 있고, AWS가 2016년 이 동작을 AWS SDK에 넣었다고 씁니다. AWS SDK 문서가 설명하는 2026년 재시도 동작에서 표준 모드의 **재시도 할당량**은 500토큰에서 시작해 일시적 오류 재시도마다 14토큰을 쓰고, 바닥나면 재시도하지 않고 오류를 그대로 돌려줍니다. 이 버킷은 보통 SDK 클라이언트 인스턴스마다 하나입니다. aws-sdk-go-v2 v1.49.1의 표준 재시도기는 일시적 오류에 35번 재시도를 허락한 뒤 거절했습니다.",
          "같은 백오프에 이 할당량을 클라이언트 전체가 나눠 쓰게 하자 이 시뮬레이션에서 전체 시도는 3,035번, 버린 처리는 0개였고, 서버가 돌아온 4.00초에 바로 회복했습니다. 최대 시도 횟수(max_attempts)는 이 모델에 넣지 않았습니다. 재시도 비율에 상한을 두는 방식은 [재시도 예산](retry-budget)에서, 실패가 이어지면 호출을 보내지 않는 방식은 [서킷 브레이커](circuit-breaker)에서 다룹니다.",
        ],
        note: {
          kind: "cost",
          text: "할당량이 바닥나면 일시적인 실패도 바로 호출자에게 오류로 돌아갑니다. 이 시뮬레이션에서 장애 동안 들어온 요청 900개가 재시도 없이 실패했습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Immediate retry",
        gloss: "Sending a failed request again at once, without waiting.",
      },
      {
        term: "Metastable failure",
        gloss:
          "A failure whose bad state persists after the trigger is removed, held by a sustaining effect such as retries.",
        slug: "metastable-failure",
      },
      {
        term: "Fixed-interval retry",
        gloss: "Waiting the same time before every retry.",
      },
      {
        term: "Exponential backoff",
        gloss:
          "Increasing the wait between tries exponentially after every attempt, usually up to a cap.",
        slug: "exponential-backoff",
      },
      {
        term: "Jitter",
        gloss: "Randomness added to the backoff to spread the retries around in time.",
        slug: "jitter",
      },
      {
        term: "Retry quota",
        gloss:
          "The AWS SDK standard-mode token bucket: each retry takes tokens, and no retries are made once it runs out.",
      },
    ],
    chapters: [
      {
        keyword: "Immediate retry",
        title: "Send again as soon as a request fails",
        scene: "blip",
        body: [
          "Sending a failed request again at once, without waiting, is an **immediate retry**. In the Azure Architecture Center's Retry Storm antipattern example, too, the client retries immediately when a request fails and keeps retrying forever.",
          "This entry's scenes and numbers are a simulation run inside go test on one machine. Clients send 300 requests a second to a server that can serve 1,000 a second. The server queues up to 200 attempts and rejects the rest at once; a client waits 100 ms per attempt and sends again when no reply comes. When the server rejected every request for 50 ms, in this simulation all 3,000 requests completed in 3,045 attempts. It was back to its state before the outage at 1.08 s.",
        ],
        note: {
          kind: "limit",
          text: "In a blip, retrying right away hides the problem. What happens when the outage lasts a second?",
        },
      },
      {
        keyword: "Metastable failure",
        title: "A server that stays down after the outage ends",
        scene: "now",
        body: [
          "With a one-second outage, the same clients in this simulation pushed attempts up to 142,790 a second, about 143 times the capacity. The more requests fail, the more are sent again every 10 ms. Marc Brooker writes that retries are selfish: a client that retries spends more of the server's time to get a higher chance of success, and when failures are caused by overload, retries that increase load can make matters significantly worse.",
          "After the outage the queue stayed full of attempts. An attempt that waited 200 ms in the queue had already been given up by its client, so the server threw away all 7,900 it served. In 10 seconds only 400 of 3,000 requests completed, 1,100 failed past the 5 s deadline and 1,500 never finished. Bronson et al. call such a bad state that persists after the trigger is removed a **metastable failure**, and name request retries one of its most common sustaining effects. Retries piling up like this are a [retry storm](retry-storm).",
        ],
        note: {
          kind: "limit",
          text: "Retrying right away makes an attempt every 10 ms for each failed request. What if clients rested 100 ms between tries?",
        },
      },
      {
        keyword: "Fixed-interval retry",
        title: "Wait the same time before every retry",
        scene: "fixed",
        body: [
          "Clients now always wait 100 ms before sending again: a **fixed-interval retry**. In this simulation attempts peaked at 14,500 a second, about a tenth of retrying right away, and the total fell from 867,090 to 86,596.",
          "Still, when the outage ended the backlog was larger than the capacity, the queue filled up again and the server threw away 7,862 attempts. Only 438 requests completed, and it did not recover by 10 s. Azure writes that retries within a short period of time are unlikely to succeed because the service likely hasn't recovered.",
        ],
        note: {
          kind: "limit",
          text: "A fixed interval keeps sending at the same rate while the failure lasts. What if the interval grew with every failure? That is **exponential backoff**.",
        },
      },
      {
        keyword: "Exponential backoff",
        title: "Grow the wait exponentially and spread it at random",
        scene: "jitter",
        body: [
          "Brooker calls waiting between tries, instead of retrying immediately and aggressively, backoff; the most common pattern is **exponential backoff**, where the wait time is increased exponentially after every attempt, and implementations typically cap it. The same article says that when failures are caused by overload or contention, backing off often doesn't help as much as it seems like it should, and that **jitter** adds randomness to the backoff to spread the retries around in time.",
          "Before retry n, clients wait a random time between 0 and min(1 s, 20 ms × 2^(n-1)). The AWS SDK standard mode also waits random(0, 1) × min(20 s, base delay × 2^retry). In this simulation attempts peaked at 2,250 a second, with 4,733 in all. No work was thrown away, all 3,000 requests completed, and it recovered at 2.98 s.",
        ],
        note: {
          kind: "cost",
          text: "Waiting makes requests finish later. In this simulation the server was back at 2 s but the backlog took 0.98 s more, and the 99th percentile response time of completed requests was 1,360 ms. Is backoff enough when the outage lasts longer?",
        },
      },
      {
        keyword: "Retry quota",
        title: "Put a budget on retries",
        scene: "long",
        body: [
          "With a three-second outage, the same backoff and jitter did not recover by 10 s in this simulation. Attempts peaked at 4,730 a second, 31,665 in all; the server threw away 5,848 and 452 requests completed. In this simulation a client at the 1 s cap sends again every 0.5 s on average, so a large backlog exceeds the capacity on retries alone.",
          "Brooker writes that limiting retries locally with a [token bucket](token-bucket) mitigates this risk, and that AWS added this behavior to the AWS SDK in 2016. In the 2026 retry behavior the AWS SDK docs describe, the standard mode's **retry quota** starts at 500 tokens, takes 14 for each retry of a transient error, and once it runs out the SDK stops retrying and returns errors directly. The bucket is typically scoped to a single SDK client instance. The standard retryer of aws-sdk-go-v2 v1.49.1 allowed 35 retries of a transient error and then refused.",
          "With that quota shared by all clients on top of the same backoff, in this simulation attempts totaled 3,035, no work was thrown away, and the system recovered at 4.00 s, the moment the server came back. Maximum attempts (max_attempts) are not in this model. Capping the share of retries is covered in [retry budget](retry-budget), and not sending calls while failures continue in [circuit breaker](circuit-breaker).",
        ],
        note: {
          kind: "cost",
          text: "Once the quota is spent, even a transient failure goes straight back to the caller as an error. In this simulation 900 requests that arrived during the outage failed without a retry.",
        },
      },
    ],
  },
};
