import type { SceneId } from "@/entities/pattern/catalog/canary-release/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/canary-release.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/canary-release에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, nginx 1.30.8 split_clients, Go 1.26 앱 v1과 v2).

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
        term: "전체 배포",
        gloss: "새 버전을 모든 사용자에게 한 번에 내보내는 배포입니다.",
      },
      {
        term: "카나리 배포",
        gloss:
          "새 버전을 사용자 일부에게만 먼저 내보내고, 지표를 보며 넓히거나 되돌리는 배포입니다.",
      },
      {
        term: "카나리 분석",
        gloss:
          "카나리가 받은 요청의 지표를 기존 버전이나 정한 기준과 비교해 계속할지 되돌릴지 정하는 일입니다.",
      },
      {
        term: "고정 배정",
        gloss:
          "사용자 ID 같은 키의 해시로 버전을 골라, 같은 사용자의 요청이 늘 같은 버전으로 가게 하는 방식입니다.",
      },
      {
        term: "지연 회귀",
        gloss: "오류는 늘지 않았는데 새 버전의 응답이 느려진 문제입니다.",
      },
      {
        term: "표본 크기",
        gloss:
          "판단에 쓰는 카나리 요청의 수입니다. 작으면 우연히 생긴 오류 몇 건이 판단을 바꿉니다.",
      },
    ],
    chapters: [
      {
        keyword: "전체 배포",
        title: "새 버전을 모든 사용자에게 한 번에 내보내기",
        scene: "full",
        body: [
          "가장 단순한 방법은 새 버전을 모든 사용자에게 한 번에 내보내는 것입니다. AWS CodeDeploy의 AllAtOnce 설정과 [블루-그린 배포](blue-green)의 전환이 이렇게 트래픽을 옮깁니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 사용자 5,000명이 초당 400건을 보내는 서비스에서 기존 v1은 요청의 1%를, 새 v2는 5%를 500으로 답하게 했습니다. 컨트롤러는 2초마다 v2의 응답을 검사해, 50건 이상에서 오류율이 3%를 넘으면 nginx 설정을 되돌립니다. 검사 주기는 로컬 실행에 맞춰 2초로 줄였고, Argo Rollouts 문서의 분석 예시는 5분마다 측정합니다. 모두를 v2로 보내자 첫 검사인 2.0초에 롤백했지만, 그때까지 754명이 v2를 거쳤고 801건 중 48건이 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "검사가 아무리 빨라도 첫 판단 전까지 모든 사용자가 새 버전을 만납니다. Cloudflare는 2019년 7월 WAF 규칙 변경을 전체에 한 번에 내보냈고, CPU가 100% 가까이 올라 27분 동안 서비스가 멈췄습니다([잘못된 설정 배포](bad-config-push)). 새 버전을 일부 사용자에게만 먼저 보내면 어떨까요? 이것이 **카나리 배포**입니다.",
        },
      },
      {
        keyword: "카나리 배포",
        title: "일부 사용자에게만 먼저 보내고 지표로 판단하기",
        scene: "canary",
        body: [
          "**카나리 배포**는 새 버전을 사용자 일부에게만 먼저 내보내고 지표를 봅니다. 이름은 광부들이 유독 가스를 먼저 알아채려고 갱도에 데려간 카나리아에서 왔습니다. Google SRE 워크북은 카나리를 서비스 변경의 부분적이고 시간이 정해진 배포와 그 평가라고 정의합니다.",
          "같은 v2를 사용자의 25%, 5%, 1%에게 보냈습니다. 첫 실행에서 25%는 2.0초에 194명, 5%는 4.0초에 72명, 1%는 14.0초에 32명이 v2를 거친 뒤 롤백했습니다. 지표를 규칙으로 판단해 되돌리는 일이 **카나리 분석**입니다. Argo Rollouts는 분석이 실패하면 롤아웃을 중단하고 카나리 비중을 0으로 되돌립니다.",
        ],
        note: {
          kind: "cost",
          text: "비율이 작을수록 거치는 사용자는 줄지만 판단까지 오래 걸립니다. 50건을 모으는 데 1%에서는 14초가 걸렸습니다. 그런데 사용자의 5%는 어떻게 고를까요? 같은 사용자의 다음 요청은 어느 버전으로 갈까요?",
        },
      },
      {
        keyword: "고정 배정",
        title: "사용자 ID로 버전을 고정하기",
        scene: "sticky",
        body: [
          "이 실행의 nginx는 split_clients로 키를 MurmurHash2로 해시하고, 해시 범위의 5%를 카나리에 줍니다. 키가 X-User-Id이면 같은 사용자는 늘 같은 버전으로 가는 **고정 배정**이 됩니다. 사용자 500명이 20초 동안 요청하자 v2를 만난 사용자는 23명이었고, 두 버전을 모두 본 사용자는 0명이었습니다.",
          "키를 요청마다 다른 $request_id로 바꾸자 v2로 간 요청 수는 401건으로 비슷했지만, v2를 만난 사용자는 282명이었고 모두 두 버전을 오갔습니다. Google SRE 워크북은 한 클라이언트가 연달아 보낸 두 요청 중 첫 요청을 카나리가 받고, 그 응답이 바꾼 두 번째 요청이 기존 버전에 닿는 경우를 격리가 불완전한 예로 듭니다.",
        ],
        note: {
          kind: "limit",
          text: "지금까지 검사한 지표는 오류율 하나였습니다. 오류는 그대로인데 새 버전이 느려졌다면 검사가 잡을 수 있을까요?",
        },
      },
      {
        keyword: "지연 회귀",
        title: "오류율이 아닌 지연으로 잡히는 문제",
        scene: "latency",
        body: [
          "v2의 오류율은 v1과 같은 1%로 두고 응답만 150ms 느리게 했습니다. 이런 **지연 회귀**는 오류율 검사로는 보이지 않습니다. 5% 카나리를 30초 동안 돌리는 동안 롤백은 없었고, 211명이 느린 응답 566건을 받았습니다. v2의 p99는 161.7ms, v1은 7.6ms였습니다.",
          "검사에 p99 100ms 기준을 더하자 4.0초에 롤백했고, 그때까지 63명이 v2를 거쳤습니다. Google SRE 워크북은 카나리에 가장 좋은 지표로 HTTP 응답 코드와 응답 지연을 꼽고, SLI에서 출발하라고 권합니다.",
        ],
        note: {
          kind: "limit",
          text: "기준을 넘었는지는 표본으로 판단합니다. 카나리가 받은 요청이 적으면 판단을 얼마나 믿을 수 있을까요?",
        },
      },
      {
        keyword: "표본 크기",
        title: "작은 카나리일수록 흔들리는 판단",
        scene: "noise",
        body: [
          "같은 규칙으로 비율마다 다섯 번씩 돌렸습니다. 나쁜 v2를 25%에 보내면 다섯 번 모두 2.0초에, 1%에 보내면 12.0초에서 14.0초에 롤백했습니다. 5%에서는 세 번은 4.0초였지만 두 번은 오류가 우연히 적게 나와 16.0초와 26.0초까지 버텼고, 그동안 v2가 304건과 495건을 답했습니다.",
          "v1과 똑같이 1% 오류만 내는 v2도 1%에 보내면 다섯 번 중 두 번 롤백했습니다. 25%에서는 한 번도 롤백하지 않았습니다. 50건 안팎의 **표본 크기**에서는 오류 두세 건이 3% 기준을 넘기기 때문입니다. Google SRE 워크북은 질의 몇 건만 받고 카나리를 끝내면 쓸모 있는 신호가 없다고 하고, 처리량이 많을수록 대표 표본을 모으는 시간이 짧아진다고 적습니다. Netflix와 Google의 Kayenta는 같은 코드로 새로 띄운 기준 인스턴스와 카나리를 통계 검정으로 비교하고, Spinnaker의 판정기는 Mann-Whitney U 검정을 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "All-at-once deployment",
        gloss: "A deployment that releases the new version to every user at once.",
      },
      {
        term: "Canary release",
        gloss:
          "A deployment that releases the new version to a small share of users first and, watching metrics, widens it or rolls it back.",
      },
      {
        term: "Canary analysis",
        gloss:
          "Comparing the metrics of the requests the canary served with the existing version or a set threshold, to decide whether to continue or roll back.",
      },
      {
        term: "Sticky assignment",
        gloss:
          "Picking the version from a hash of a key such as the user id, so the same user's requests always reach the same version.",
      },
      {
        term: "Latency regression",
        gloss: "A new version that answers more slowly without returning more errors.",
      },
      {
        term: "Sample size",
        gloss:
          "The number of canary requests a decision rests on. With few, a handful of chance errors changes the decision.",
      },
    ],
    chapters: [
      {
        keyword: "All-at-once deployment",
        title: "Release the new version to every user at once",
        scene: "full",
        body: [
          "The simplest way is to release the new version to every user at once. AWS CodeDeploy's AllAtOnce configuration and the switch of a [blue-green deployment](blue-green) move traffic this way.",
          "This scene is a local run recorded on one machine. In a service where 5,000 users send 400 requests per second, the existing v1 answers 1% of requests with 500 and the new v2 5%. Every 2 s a controller checks v2's answers and reverts the nginx config when the error rate is over 3% across at least 50 requests. The check interval was shortened to 2 s for this local run; the analysis example in the Argo Rollouts docs measures every 5 minutes. With everyone on v2, it rolled back at the first check, 2.0 s, but by then 754 users had reached v2 and 48 of 801 requests had failed.",
        ],
        note: {
          kind: "limit",
          text: "However fast the check, every user meets the new version before the first decision. In July 2019 Cloudflare pushed a WAF rule change globally at once; CPUs went to nearly 100% and the service was down for 27 minutes ([bad configuration push](bad-config-push)). What if the new version went to only some users first? That is a **canary release**.",
        },
      },
      {
        keyword: "Canary release",
        title: "Send it to some users first and decide from metrics",
        scene: "canary",
        body: [
          "A **canary release** sends the new version to a small share of users first and watches the metrics. The name comes from the canaries coal miners took underground to warn them of toxic gas. The Google SRE workbook defines canarying as a partial and time-limited deployment of a change in a service and its evaluation.",
          "The same v2 went to 25%, 5% and 1% of users. In the first run, 194 users reached v2 before the rollback at 2.0 s with 25%, 72 by 4.0 s with 5%, and 32 by 14.0 s with 1%. Deciding from metrics by a rule and rolling back is **canary analysis**. Argo Rollouts aborts the rollout when the analysis fails and sets the canary weight back to zero.",
        ],
        note: {
          kind: "cost",
          text: "The smaller the share, the fewer users reach the canary, but the longer the decision takes: collecting 50 requests took 14 s at 1%. How are the 5% of users picked, though? Where does the same user's next request go?",
        },
      },
      {
        keyword: "Sticky assignment",
        title: "Pin each user to one version by user id",
        scene: "sticky",
        body: [
          "nginx in this run uses split_clients: it hashes a key with MurmurHash2 and gives 5% of the hash range to the canary. With X-User-Id as the key, the same user always reaches the same version, a **sticky assignment**. When 500 users sent requests for 20 s, 23 users met v2 and 0 users saw both versions.",
          "With the key changed to $request_id, different for every request, about as many requests went to v2 (401), but 282 users met v2 and every one of them went back and forth between the versions. The Google SRE workbook gives as an example of imperfect isolation two consecutive requests from one client: the canary handles the first, and its response changes the second, which lands on the control.",
        ],
        note: {
          kind: "limit",
          text: "So far the check has looked at one metric, the error rate. Can it catch a new version that got slower without more errors?",
        },
      },
      {
        keyword: "Latency regression",
        title: "A problem that shows in latency, not in errors",
        scene: "latency",
        body: [
          "This v2 kept v1's 1% error rate and answered 150 ms more slowly. An error-rate check cannot see such a **latency regression**. A 5% canary ran for 30 s without a rollback while 211 users got 566 slow answers. v2's p99 was 161.7 ms against v1's 7.6 ms.",
          "With a p99 limit of 100 ms added to the check, it rolled back at 4.0 s, after 63 users had reached v2. The Google SRE workbook names HTTP return codes and response latency as likely the best canary metrics and advises starting from SLIs.",
        ],
        note: {
          kind: "limit",
          text: "Whether a limit was crossed is decided from a sample. When the canary has served few requests, how far can that decision be trusted?",
        },
      },
      {
        keyword: "Sample size",
        title: "The smaller the canary, the shakier the decision",
        scene: "noise",
        body: [
          "The same rule ran five times per share. With the bad v2 on 25% it rolled back at 2.0 s every time; on 1%, between 12.0 s and 14.0 s. On 5% three runs rolled back at 4.0 s, but in two the errors came out low by chance and v2 lasted until 16.0 s and 26.0 s, answering 304 and 495 requests meanwhile.",
          "A v2 exactly as good as v1, with 1% errors, was rolled back in two of five runs on 1%, and never on 25%. With a **sample size** around 50 requests, two or three errors cross the 3% limit. The Google SRE workbook says ending a canary after just a handful of queries gives no useful signal, and that the higher the processing rate, the less time a representative sample takes. Kayenta, from Netflix and Google, compares the canary with a newly started baseline running the same code using statistical tests, and Spinnaker's judge uses the Mann-Whitney U test.",
        ],
      },
    ],
  },
};
