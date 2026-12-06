import type { SceneId } from "@/entities/pattern/catalog/rollback/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/rollback.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/rollback에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU 안 k3s v1.34.2와 PostgreSQL 17.12, Go 1.26 앱).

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
        term: "롤백",
        gloss:
          "문제가 생긴 새 버전 대신 직전 버전으로 되돌려 원인을 고치기 전에 피해부터 멈추는 일입니다.",
      },
      {
        term: "아티팩트 보관",
        gloss:
          "직전 버전의 이미지나 빌드 결과를 지우지 않고 바로 다시 배포할 수 있게 남겨 두는 일입니다.",
      },
      {
        term: "트래픽 전환",
        gloss: "아직 떠 있는 직전 버전으로 라우터나 Service가 요청을 다시 보내게 하는 롤백입니다.",
      },
      {
        term: "킬 스위치",
        gloss: "배포를 되돌리지 않고 운영자가 문제 기능만 바로 끄는 스위치입니다.",
      },
      {
        term: "2단계 배포",
        gloss:
          "새 형식을 읽기만 하는 버전을 먼저 모두 배포하고, 그다음 단계에서 새 형식으로 쓰기 시작하는 배포입니다.",
      },
      {
        term: "롤포워드",
        gloss: "되돌리는 대신 문제를 고친 새 버전을 내보내는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "롤백",
        title: "직전 버전을 다시 배포하기",
        scene: "undo",
        body: [
          "Google SRE는 장애의 약 70%가 운영 중인 시스템의 변경에서 온다고 봅니다. 그래서 문제가 생기면 원인을 찾기 전에 변경을 되돌리는 **롤백**을 먼저 합니다. 되돌릴 수 없으면 장애 중에 고친 버전을 만들어 배포해야 하고, 그만큼 사용자 영향이 늘어납니다. Kubernetes에서는 kubectl rollout undo가 Deployment를 이전 리비전의 파드 템플릿으로 되돌립니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 요청 10건 중 3건에 500을 내는 v2에 초당 200건을 보내다가 3초에 rollout undo를 실행했습니다. 되돌리기도 maxSurge 1, maxUnavailable 0인 [롤링 업데이트](rolling-update)라서 v1 파드가 하나씩 준비될 때마다 실패가 줄었고, 실패는 undo 7.5초 뒤에 멈췄습니다.",
        ],
        note: {
          kind: "limit",
          text: "이만큼 빠른 것은 v1 이미지가 노드에 남아 있었기 때문입니다. 이미지가 없으면 어떻게 될까요? 그래서 **아티팩트 보관**이 필요합니다.",
        },
      },
      {
        keyword: "아티팩트 보관",
        title: "직전 아티팩트를 남겨 두기",
        scene: "artifact",
        body: [
          "Deployment가 롤백을 위해 남기는 것은 옛 ReplicaSet, 즉 파드 템플릿입니다. 기본 10개까지 남기지만 템플릿에는 이미지 이름만 있고 이미지 자체는 없습니다. 노드에도 레지스트리에도 이미지가 없으면 새 파드는 ImagePullBackOff에 머물며, Kubernetes는 간격을 늘려 가며 최대 300초 간격으로 다시 시도합니다.",
          "노드에서 v1 이미지를 지운 뒤 같은 rollout undo를 실행했습니다. 새 v1 파드는 ErrImagePull을 거쳐 ImagePullBackOff에 머물렀습니다. 8초부터 소스에서 v1을 다시 빌드해 노드로 가져오는 데 8.6초가 걸려 16.7초에 이미지가 돌아왔습니다. 그래도 첫 v1 파드는 13초 뒤인 29.7초에 준비됐습니다. 이 간격이 늘어난 재시도 간격 때문인지는 kubelet 로그로 확인하지 않았습니다. 실패는 undo 32.7초 뒤에야 멈췄습니다. Cloudflare의 2019년 장애에서도 WAF 롤백 계획은 전체 빌드를 두 번 돌려야 해서 너무 오래 걸렸습니다. **아티팩트 보관**은 직전 버전을 빌드 없이 바로 배포할 수 있게 남겨 두는 일입니다.",
        ],
        note: {
          kind: "limit",
          text: "아티팩트가 있어도 다시 배포하는 롤백은 새 파드가 뜨고 준비될 때까지 걸립니다. 직전 버전을 아예 내리지 않고 남겨 두면 어떨까요?",
        },
      },
      {
        keyword: "트래픽 전환",
        title: "떠 있는 직전 버전으로 트래픽 옮기기",
        scene: "switch",
        body: [
          "v1과 v2 Deployment를 둘 다 띄워 두고 Service가 v2를 가리키게 했습니다. 3초에 Service의 selector를 v1으로 바꾸는 **트래픽 전환**을 하자, 실패는 64.5ms 뒤에 멈췄습니다. 바꾼 뒤에 실패한 요청은 7건이었습니다.",
          "새 파드를 띄울 필요가 없으므로 되돌리는 시간이 라우팅 변경 시간뿐입니다. 이렇게 옛 환경을 남겨 두고 전환하는 배포가 [블루-그린 배포](blue-green)입니다.",
        ],
        note: {
          kind: "cost",
          text: "직전 버전을 계속 띄워 두는 만큼 자원이 듭니다. 그리고 문제가 배포 전체가 아니라 새 기능 하나라면, 그 기능만 끌 수는 없을까요?",
        },
      },
      {
        keyword: "킬 스위치",
        title: "문제 기능만 끄기",
        scene: "flag",
        body: [
          "v2의 실패는 플래그 new-checkout이 켜져 있을 때만 납니다. 앱은 플래그 파일을 1초마다 읽고, 3초에 플래그를 끄자 실패는 0.9초 뒤에 멈췄습니다. 장면은 같은 v2를 세 방법으로 되돌린 처음 15초를 나란히 보여 줍니다. Pete Hodgson은 운영자가 새 기능을 빠르게 끌 수 있게 하는 Ops 토글을 설명하며, 오래 남는 **킬 스위치**도 드물지 않다고 적습니다. 플래그를 다루는 방법은 [피처 플래그](feature-flag)에서 봅니다.",
          "Google Cloud의 2025년 6월 장애에서 Service Control의 새 코드 경로에는 끄는 red-button이 있었지만 피처 플래그로 보호되지 않았습니다. red-button은 시작 약 25분 뒤 준비됐고 40분 안에 배포를 마쳐 복구가 시작됐습니다. Cloudflare는 2019년 장애에서 WAF를 전 세계에서 끄는 global terminate를 14:07에 실행했고, 14:09에 트래픽과 CPU가 돌아왔습니다. 설정을 내보내다 생기는 장애는 [잘못된 설정 배포](bad-config-push)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "세 방법 모두 직전 버전이 지금의 데이터를 읽을 수 있다고 가정합니다. 새 버전이 옛 버전이 모르는 값을 이미 저장했다면 어떻게 될까요?",
        },
      },
      {
        keyword: "2단계 배포",
        title: "새 데이터를 읽는 버전부터 배포하기",
        scene: "data",
        body: [
          "v2는 주문 다섯 건 중 하나를 새 상태 on_hold로 저장하고, v1은 on_hold를 읽지 못합니다. 주문 쓰기와 읽기를 초당 100건씩 보내며 2초에 v2로, 5초에 v1으로 되돌렸습니다. 되돌린 뒤에도 읽기 요청 25건이 실패했고, 그중 15건은 전환 0.5초 뒤부터 9초 사이에 났습니다. AWS는 롤백하지 못하는 가장 흔한 이유가 이런 프로토콜 변경이라고 적습니다.",
          "AWS는 **2단계 배포**로 이를 피합니다. 먼저 새 형식을 읽을 수 있지만 쓰지는 않는 버전을 모두 배포하고, 다음 단계에서 쓰기를 바꿉니다. 같은 실행에서 v1 대신 on_hold를 읽는 v1.5로 되돌리자 읽기 실패는 전환 직후 0.5초 동안의 4건뿐이었습니다. 9초에는 결함을 고친 v2.1을 내보냈고 실패는 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "앱은 이렇게 준비할 수 있습니다. 그런데 마이그레이션이 열을 지웠다면, down 마이그레이션으로 스키마도 되돌릴 수 있을까요?",
        },
      },
      {
        keyword: "롤포워드",
        title: "되돌리지 못하는 마이그레이션 뒤에 앞으로 고치기",
        scene: "migration",
        body: [
          "v2의 마이그레이션은 dbmate 형식으로 up과 down 구역을 두고, 각 구역은 한 트랜잭션으로 실행됩니다. up은 상태 CHECK 제약에 on_hold를 더하고 legacy_total 열을 지웁니다. v1은 legacy_total을 읽고 씁니다.",
          "2초에 up을 실행하고 v2로 바꿨습니다. 2초에서 5초 사이의 실패는 대부분 v2의 결함 때문입니다. 5초에 v1으로 되돌리자 legacy_total 열이 없어 요청 400건 중 388건이 실패했습니다. 7초에 down 구역을 실행했지만, v2가 저장한 on_hold 주문 때문에 옛 CHECK 제약을 다시 더하는 문장이 실패했고 구역 전체가 되돌려졌습니다. 그 뒤 2초 동안 요청 400건이 모두 실패했습니다. 깨끗한 표에서 down이 성공한 경우에도 legacy_total은 200행 모두 비어 있는 열로 돌아왔습니다. up이 지운 값은 down으로 돌아오지 않습니다.",
          "9초에 legacy_total 없이 동작하고 on_hold를 읽는 v2.1을 내보내는 **롤포워드**를 하자, 바꾸는 순간의 22건 뒤로 실패가 멈췄습니다. 지우는 마이그레이션은 앱을 되돌릴 일이 없어진 뒤로 미루는 것이 안전합니다. 먼저 넓히고 나중에 줄이는 이 방법을 [확장 후 축소](expand-contract)라고 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Rollback",
        gloss:
          "Going back from a bad new version to the previous one, to stop the damage before fixing the cause.",
      },
      {
        term: "Keeping artifacts",
        gloss:
          "Keeping the previous version's image or build output so it can be deployed again at once.",
      },
      {
        term: "Traffic switch",
        gloss:
          "A rollback where the router or Service sends requests back to the previous version, still running.",
      },
      {
        term: "Kill switch",
        gloss:
          "A switch an operator flips to turn off only the bad feature, without undoing the deployment.",
      },
      {
        term: "Two-phase deployment",
        gloss:
          "Deploying a version that only reads the new format everywhere first, and starting to write it in the next phase.",
      },
      {
        term: "Roll forward",
        gloss: "Releasing a new version that fixes the problem instead of going back.",
      },
    ],
    chapters: [
      {
        keyword: "Rollback",
        title: "Deploy the previous version again",
        scene: "undo",
        body: [
          "Google SRE finds that about 70% of outages come from changes to a live system. So when something goes wrong, the change is undone before the cause is found: a **rollback**. Without one, a fixed version has to be built and deployed during the outage, and user impact grows meanwhile. In Kubernetes, kubectl rollout undo takes a Deployment back to the Pod template of the previous revision.",
          "This scene is a local run recorded on one machine. A v2 that answers 3 of every 10 requests with 500 took 200 requests per second, and rollout undo ran at 3 s. The undo is itself a [Rolling Update](rolling-update) with maxSurge 1 and maxUnavailable 0, so failures fell as each v1 Pod became ready, and they stopped 7.5 s after the undo.",
        ],
        note: {
          kind: "limit",
          text: "It was this fast because the v1 image was still on the node. What if the image is gone? That is why **keeping artifacts** matters.",
        },
      },
      {
        keyword: "Keeping artifacts",
        title: "Keep the previous artifact",
        scene: "artifact",
        body: [
          "What a Deployment keeps for rollback is old ReplicaSets, that is, Pod templates. It keeps 10 by default, but a template holds only the image name, not the image. With the image on neither the node nor a registry, new Pods stay in ImagePullBackOff, and Kubernetes retries with growing delays of up to 300 s.",
          "The same rollout undo ran after the v1 image was removed from the node. The new v1 Pods went through ErrImagePull into ImagePullBackOff. Rebuilding v1 from source from 8 s and loading it onto the node took 8.6 s, so the image was back at 16.7 s. Still, the first v1 Pod was ready only at 29.7 s, 13 s later. Whether the growing retry delay caused that gap was not checked in the kubelet logs. Failures stopped only 32.7 s after the undo. In Cloudflare's 2019 outage, too, the WAF rollback plan needed the complete build to run twice and took too long. **Keeping artifacts** means keeping the previous version deployable without a build.",
        ],
        note: {
          kind: "limit",
          text: "Even with the artifact, a rollback that redeploys waits for new Pods to start and become ready. What if the previous version were never taken down?",
        },
      },
      {
        keyword: "Traffic switch",
        title: "Move traffic to the previous version, still running",
        scene: "switch",
        body: [
          "Deployments for v1 and v2 both ran, with the Service pointing at v2. A **traffic switch** at 3 s, changing the Service selector to v1, stopped failures after 64.5 ms; 7 requests failed after the switch.",
          "No new Pod has to start, so going back takes only as long as the routing change. A deployment that keeps the old environment and switches like this is [Blue-Green Deployment](blue-green).",
        ],
        note: {
          kind: "cost",
          text: "Keeping the previous version running costs resources. And if the problem is one new feature rather than the whole deployment, could only that feature be turned off?",
        },
      },
      {
        keyword: "Kill switch",
        title: "Turn off only the bad feature",
        scene: "flag",
        body: [
          "v2 fails only while the flag new-checkout is on. The app reads the flag file every second; turning the flag off at 3 s stopped failures 0.9 s later. The scene shows the first 15 s of the same v2 undone three ways side by side. Pete Hodgson describes Ops toggles that let operators turn a new feature off quickly, and notes that long-lived **kill switches** are not uncommon. Handling flags is covered in [Feature Flag](feature-flag).",
          "In Google Cloud's June 2025 outage, Service Control's new code path had a red-button to turn it off but was not protected by a feature flag. The red-button was ready about 25 minutes after the start, and its rollout finished within 40 minutes, when recovery began. In its 2019 outage Cloudflare ran a global terminate of the WAF at 14:07, and traffic and CPU were back at 14:09. Outages from pushing configuration are covered in [Bad Configuration Push](bad-config-push).",
        ],
        note: {
          kind: "limit",
          text: "All three assume the previous version can read the data as it is now. What if the new version already stored values the old one does not know?",
        },
      },
      {
        keyword: "Two-phase deployment",
        title: "Deploy the version that reads the new data first",
        scene: "data",
        body: [
          "v2 stores one order in five with a new status, on_hold, and v1 cannot read on_hold. With 100 order writes and 100 reads per second, traffic moved to v2 at 2 s and back to v1 at 5 s. After going back, 25 reads still failed, 15 of them between half a second after the switch and 9 s. AWS writes that such protocol changes are the most common reason a rollback is not safe.",
          "AWS avoids this with a **two-phase deployment**: first deploy everywhere a version that can read the new format but does not write it, then change the writes in the next phase. In the same run, going back to v1.5, which reads on_hold, in place of v1 left only 4 failed reads, all in the half second after the switch. At 9 s, v2.1 with the defect fixed went out, and 0 requests failed.",
        ],
        note: {
          kind: "limit",
          text: "Apps can be prepared this way. But if a migration dropped a column, can a down migration take the schema back too?",
        },
      },
      {
        keyword: "Roll forward",
        title: "Fix forward after a migration that cannot be undone",
        scene: "migration",
        body: [
          "v2's migration uses dbmate's format with an up and a down section, each run in one transaction. The up section adds on_hold to the status CHECK constraint and drops the legacy_total column. v1 reads and writes legacy_total.",
          "At 2 s the up section ran and traffic moved to v2; the failures from 2 s to 5 s are mostly v2's defect. Going back to v1 at 5 s failed 388 of 400 requests, because legacy_total was gone. The down section ran at 7 s, but the statement that adds the old CHECK constraint back failed on the on_hold orders v2 had stored, and the whole section was rolled back. All 400 requests in the next 2 s failed. Even where down succeeded on a clean table, legacy_total came back empty in all 200 rows: values the up section dropped do not come back with down.",
          "At 9 s, a **roll forward** to v2.1, which works without legacy_total and reads on_hold, stopped failures after 22 at the moment of the switch. A migration that removes something is safest after the app can no longer need to go back. Widening first and narrowing later is called [expand and contract](expand-contract).",
        ],
      },
    ],
  },
};
