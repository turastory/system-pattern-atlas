import type { SceneId } from "@/entities/pattern/catalog/disaster-recovery-strategies/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/disaster-recovery-strategies.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/disaster-recovery-strategies에서 PostgreSQL 17.12로 기록한 로컬 실행을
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
        term: "백업 복원",
        gloss:
          "다른 리전에 백업만 두었다가, 장애 때 인프라와 앱을 새로 만들고 데이터를 복원하는 전략입니다.",
      },
      {
        term: "파일럿 라이트",
        gloss:
          "복구 리전에 데이터는 복제로 늘 살려 두고, 앱 서버는 꺼 두었다가 장애 때 켜는 전략입니다.",
      },
      {
        term: "웜 스탠바이",
        gloss:
          "복구 리전에 규모만 줄인 완전한 복사본을 늘 실행해 두는 전략입니다. 장애 때 데이터를 승격하고 트래픽을 넘깁니다.",
      },
      {
        term: "멀티 사이트 액티브-액티브",
        gloss:
          "여러 리전이 평소에도 모두 트래픽을 받는 전략입니다. 한 리전을 잃으면 그 리전으로 보내던 요청만 다른 리전으로 돌립니다.",
      },
      {
        term: "RTO와 RPO",
        gloss:
          "RTO는 서비스가 다시 살아날 때까지 허용하는 시간이고, RPO는 잃어도 되는 데이터의 시간 범위입니다.",
        slug: "rto-rpo",
      },
    ],
    chapters: [
      {
        keyword: "백업 복원",
        title: "백업에서 복원하기",
        scene: "backup-restore",
        body: [
          "**백업 복원**은 다른 리전에 백업만 두는 전략입니다. AWS는 장애 때 인프라와 앱을 새로 만들고 데이터를 복원한다고 설명합니다. 평소 비용은 가장 적습니다.",
          "이 장면은 클라우드가 아니라 한 호스트에서 PostgreSQL 17.12와 작은 Node 앱 서버로 region-a와 region-b를 흉내 낸 기록입니다. region-b에는 10초마다 찍은 백업만 있습니다. 0초에 region-a를 네트워크에서 끊고 멈췄습니다. 헬스 체크가 1.04초에 장애로 판단했고, 복원과 앱 시작, 트래픽 전환을 거쳐 1.46초에 쓰기가 다시 성공했습니다. 확인을 받은 쓰기 1,790건 중 마지막 백업 뒤의 683건을 잃었습니다.",
        ],
        note: {
          kind: "limit",
          text: "마지막 백업 뒤의 쓰기는 모두 잃습니다. AWS가 이 전략에 제시하는 RPO는 몇 시간이고 RTO는 24시간 이하입니다. 데이터만이라도 복구 리전에 늘 살려 두면 어떨까요?",
        },
      },
      {
        keyword: "파일럿 라이트",
        title: "데이터만 켜 두기",
        scene: "pilot-light",
        body: [
          "**파일럿 라이트**는 데이터만 복구 리전에 늘 살려 둡니다. AWS는 데이터베이스를 복제해 두고 앱 서버는 꺼 두었다가, 장애 때 켜고 늘린다고 설명합니다. 평소에 한 리전만 트래픽을 받는 [액티브-패시브](active-passive) 형태입니다.",
          "이 기록에서 region-b의 데이터베이스는 비동기 복제본이었고, 장애 직전 82ms 뒤처져 있었습니다. 헬스 체크가 1.07초에 장애로 판단한 뒤 복제본을 승격하고 앱 서버를 켰습니다. 1.32초에 쓰기가 다시 성공했고, 확인을 받은 쓰기 798건 중 잃은 것은 없었습니다. 이번에는 복제가 따라잡았지만, 비동기 복제라 장애 순간 전하지 못한 커밋은 잃을 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "앱 서버를 켜는 단계가 남습니다. 이 실습은 프로세스만 띄워 0.11초였지만, 클라우드에서 서버를 새로 띄우고 늘리는 데는 그보다 오래 걸립니다. 앱도 작게 켜 두면 어떨까요?",
        },
      },
      {
        keyword: "웜 스탠바이",
        title: "작게 켜 두기",
        scene: "warm-standby",
        body: [
          "**웜 스탠바이**는 복구 리전에 작은 복사본을 늘 실행해 둡니다. AWS는 규모만 줄였을 뿐 완전히 동작하는 복사본이라, 장애 때 바로 요청을 받고 늘릴 수 있다고 설명합니다.",
          "이 기록에서는 region-b의 앱 서버가 이미 떠 있어서 단계가 승격과 전환 두 개뿐이었습니다. 헬스 체크가 1.07초에 장애로 판단했고, 승격에 0.11초가 걸려 1.22초에 쓰기가 다시 성공했습니다. 확인을 받은 쓰기 801건 중 잃은 것은 없었습니다.",
        ],
        note: {
          kind: "cost",
          text: "평소에 요청을 받지 않는 서버 값을 냅니다. 그리고 장애를 감지하는 동안에는 여전히 모든 요청이 실패합니다. 복구 리전도 평소에 요청을 받게 하면 어떨까요?",
        },
      },
      {
        keyword: "멀티 사이트 액티브-액티브",
        title: "두 리전에서 모두 받기",
        scene: "active-active",
        body: [
          "**멀티 사이트 액티브-액티브**는 두 리전이 평소에도 모두 요청을 받습니다. [액티브-액티브](active-active) 형태이고, AWS는 네 전략 중 가장 비싸고 복잡하다고 설명합니다. 쓰기를 한 리전으로 모으는 방식을 write global이라고 부릅니다.",
          "이 기록은 읽기는 가까운 리전에서, 쓰기는 모두 region-a에서 처리했습니다. region-b 근처의 독자 r6은 장애 내내 읽기가 한 번도 실패하지 않았습니다. 대신 region-b 근처의 작성자는 쓰기마다 리전 사이를 오가서, 장애 전 중앙값이 87ms였습니다. region-a 근처 작성자는 6ms였습니다. 쓰기는 복제본을 승격한 뒤 1.22초에 다시 성공했고 잃은 것은 없었습니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기를 한 리전으로 모으면 먼 리전의 쓰기마다 왕복 지연이 붙습니다. 같은 데이터를 여러 리전에서 쓰게 하면 동시에 쓴 값을 하나로 맞춰야 합니다. AWS 문서는 DynamoDB global tables가 마지막에 쓴 값을 남긴다고 설명합니다. 네 전략은 무엇을 기준으로 고를까요?",
        },
      },
      {
        keyword: "RTO와 RPO",
        title: "목표에 맞춰 고르기",
        scene: "compare",
        body: [
          "AWS는 네 전략을 비용과 복잡도가 늘고 **RTO와 RPO**가 줄어드는 순서로 나열합니다. 백업 복원은 RPO 몇 시간, 파일럿 라이트는 몇 분, 웜 스탠바이는 몇 초이고, 멀티 사이트 액티브-액티브는 0에 가깝습니다. 목표를 먼저 정하고, 그 목표를 지키는 가장 싼 전략을 고릅니다.",
          "이 장면은 네 기록의 단계를 나란히 놓습니다. 단계는 3, 3, 2, 2개였고 RTO는 1.46초, 1.32초, 1.22초, 1.22초였습니다. 잃은 쓰기는 백업 복원만 683건이었습니다. RTO 차이가 작은 것은 이 실습이 한 호스트에서 작은 데이터를 다뤘기 때문입니다. 클라우드에서는 복원하고 서버를 띄우는 단계가 훨씬 깁니다.",
          "전환은 시험해 봐야 믿을 수 있습니다. AWS는 계획하고 시험한 전략이 없으면 복구 목표를 달성하기 어렵다고 설명합니다. AWS는 헬스 체크로 자동 전환하는 방식은 조심해서 쓰라고 합니다. 오판으로 전환하면 필요 없이 가용성과 데이터를 잃기 때문입니다. GitHub은 2018년 43초의 [네트워크 단절](network-partition) 뒤 자동으로 리전을 넘어 주 서버를 옮겼고, 그런 승격을 막도록 설정을 바꾸겠다고 밝혔습니다. 데이터센터 하나의 장애는 리전 안의 [다중 가용 영역 배포](multi-az)로 견딜 수 있습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Backup and restore",
        gloss:
          "Keep only backups in another Region; when disaster strikes, build the infrastructure and application again and restore the data.",
      },
      {
        term: "Pilot light",
        gloss:
          "Keep the data live in the recovery Region through replication, with the application servers switched off until a disaster.",
      },
      {
        term: "Warm standby",
        gloss:
          "Keep a scaled-down but fully working copy running in the recovery Region. When disaster strikes, promote the data and route traffic to it.",
      },
      {
        term: "Multi-site active/active",
        gloss:
          "Every Region takes traffic in normal operation. When one is lost, only the requests that went there move to another Region.",
      },
      {
        term: "RTO and RPO",
        gloss:
          "RTO is how long the service may stay down; RPO is how much data, measured in time, may be lost.",
        slug: "rto-rpo",
      },
    ],
    chapters: [
      {
        keyword: "Backup and restore",
        title: "Restore from backups",
        scene: "backup-restore",
        body: [
          "**Backup and restore** keeps only backups in another Region. AWS describes it as building the infrastructure and application again when disaster strikes, then restoring the data. It costs the least in normal operation.",
          "This scene is a local recording, not a cloud provider: PostgreSQL 17.12 and a small Node app server on one host stand in for region-a and region-b. region-b holds only backups taken every 10 seconds. At 0 s region-a was cut off the network and stopped. The health check declared it lost at 1.04 s, and after restoring, starting the app and routing, writes succeeded again at 1.46 s. Of the 1,790 acknowledged writes, the 683 made after the last backup were lost.",
        ],
        note: {
          kind: "limit",
          text: "Every write since the last backup is lost. AWS gives this strategy an RPO of hours and an RTO of 24 hours or less. What if at least the data stayed live in the recovery Region?",
        },
      },
      {
        keyword: "Pilot light",
        title: "Keep only the data running",
        scene: "pilot-light",
        body: [
          "**Pilot light** keeps only the data live in the recovery Region. AWS describes replicating the database while the application servers stay off, then switching them on and scaling them out when disaster strikes. Only one Region takes traffic in normal operation, the [Active-Passive](active-passive) shape.",
          "In this recording region-b's database was an asynchronous replica, 82 ms behind just before the loss. The health check declared region-a lost at 1.07 s; the replica was promoted and the app server started. Writes succeeded again at 1.32 s, and none of the 798 acknowledged writes was lost. The replica caught up this time, but with asynchronous replication a commit not yet sent at the moment of loss can be lost.",
        ],
        note: {
          kind: "limit",
          text: "Starting the app servers is still a step. Here it only started a process and took 0.11 s; launching and scaling servers in a cloud takes longer. What if the app ran too, just smaller?",
        },
      },
      {
        keyword: "Warm standby",
        title: "Keep a small copy running",
        scene: "warm-standby",
        body: [
          "**Warm standby** keeps a small copy running in the recovery Region. AWS describes it as scaled down but fully functional, so it can take requests at once and scale out.",
          "In this recording region-b's app server was already running, so there were only two steps: promote and route. The health check declared region-a lost at 1.07 s, promotion took 0.11 s, and writes succeeded again at 1.22 s. None of the 801 acknowledged writes was lost.",
        ],
        note: {
          kind: "cost",
          text: "You pay for servers that take no requests in normal operation, and every request still fails while the loss is being detected. What if the recovery Region took requests all along?",
        },
      },
      {
        keyword: "Multi-site active/active",
        title: "Take traffic in both Regions",
        scene: "active-active",
        body: [
          "**Multi-site active/active** has both Regions take requests in normal operation. It is the [Active-Active](active-active) shape, and AWS calls it the most expensive and complex of the four. Sending every write to one Region is called write global.",
          "This recording served reads from the nearby Region and every write from region-a. Reader r6, near region-b, had no failed read through the whole loss. In exchange, writers near region-b crossed between the Regions on every write, with a median of 87 ms before the loss against 6 ms for writers near region-a. Writes succeeded again at 1.22 s after the replica was promoted, and none was lost.",
        ],
        note: {
          kind: "cost",
          text: "Writing through one Region adds a round trip to every write from the far Region. Letting several Regions write the same data means reconciling concurrent writes into one value; AWS says DynamoDB global tables keep the last writer's value. What decides among the four?",
        },
      },
      {
        keyword: "RTO and RPO",
        title: "Choose by the objectives",
        scene: "compare",
        body: [
          "AWS lists the four strategies in order of rising cost and complexity and falling **RTO and RPO**. Backup and restore has an RPO of hours, pilot light of minutes, warm standby of seconds, and multi-site active/active near zero. Set the objectives first, then pick the cheapest strategy that meets them.",
          "This scene lines up the steps of the four recordings. They had 3, 3, 2 and 2 steps, and RTOs of 1.46 s, 1.32 s, 1.22 s and 1.22 s. Only backup and restore lost writes: 683. The RTOs are close because this lab handled little data on one host. In a cloud, restoring and launching servers take far longer.",
          "A failover can be trusted only once it has been tested. AWS says recovery objectives are hard to meet without a strategy that has been planned and tested. AWS says failover started automatically from health checks should be used with caution, because a failover on a false alarm loses availability and data for nothing. After a 43-second [network partition](network-partition) in 2018, GitHub's databases were promoted across Regions automatically, and GitHub said it would change its configuration to prevent such promotions. The loss of one data center can be handled inside the Region with [Multi-AZ Deployment](multi-az).",
        ],
      },
    ],
  },
};
