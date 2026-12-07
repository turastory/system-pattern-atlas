import type { RunName } from "@/entities/pattern/catalog/runbook/recordedRuns";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/runbook.tsv
// 기록한 실행: research/verify/runbook/ (site/evidence/verify/runbook/)
// 명령과 쿼리 시간은 잰 값이고, 적어 둔 런북의 단계당 40초는 모델 가정입니다.

/** One recorded run, played on a seconds axis. */
export type RunbookSceneSpec =
  | {
      readonly kind: "steps";
      readonly run: RunName;
      readonly axisS: number;
      /** Run seconds the scene plays before it holds. */
      readonly playS: number;
      /** Animation time for those seconds. */
      readonly runMs: number;
      readonly errorsRow?: boolean;
    }
  | {
      readonly kind: "alert";
      readonly axisS: number;
      readonly playS: number;
      readonly runMs: number;
    };

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: RunbookSceneSpec;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** How long a scene plays before its last frame holds. */
export function sceneRunMs(scene: RunbookSceneSpec): number {
  return scene.runMs;
}

export const SCENES = {
  written: { kind: "steps", run: "writtenCurrent", axisS: 240, playS: 220, runMs: 6_000 },
  alert: { kind: "alert", axisS: 80, playS: 75, runMs: 5_000 },
  stale: {
    kind: "steps",
    run: "writtenStale",
    axisS: 60,
    playS: 55,
    runMs: 4_000,
    errorsRow: true,
  },
  precheck: { kind: "steps", run: "execStale", axisS: 20, playS: 18, runMs: 3_000 },
  executable: { kind: "steps", run: "execCurrent", axisS: 20, playS: 18, runMs: 6_000 },
} as const satisfies Record<string, RunbookSceneSpec>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "런북",
        gloss: "정해진 결과를 내려고 따르는 확인과 조치 단계를 적어 둔 문서입니다.",
      },
      {
        term: "온콜",
        gloss: "정해진 기간 동안 알림을 받고 정해진 시간 안에 대응을 시작하는 당번입니다.",
        slug: "on-call",
      },
      {
        term: "runbook_url",
        gloss: "알림이 따라야 할 런북 주소를 담는 Prometheus 알림 규칙의 annotation입니다.",
      },
      {
        term: "낡은 런북",
        gloss: "시스템이 바뀐 뒤에도 고치지 않아 지금 시스템과 맞지 않는 런북입니다.",
      },
      {
        term: "사전 확인",
        gloss: "다음 단계로 넘어가기 전에 기대한 답을 받았는지 보는 확인입니다. 아니면 멈춥니다.",
      },
      {
        term: "실행 가능한 런북",
        gloss: "런북의 단계와 확인을 코드로 옮겨 사람 대신 돌리는 런북입니다.",
      },
    ],
    chapters: [
      {
        keyword: "런북",
        title: "확인과 조치 순서 적어 두기",
        scene: SCENES.written,
        body: [
          "**런북**은 정해진 결과를 내려고 따르는 단계를 적어 둔 문서입니다. AWS는 가장 단순한 런북을 체크리스트로 보고, 원하는 결과, 필요한 도구와 권한, 오류 처리와 에스컬레이션을 담으라고 합니다. GitLab의 런북 저장소는 증상, 사전 확인, 해결, 사후 확인, 롤백 순서로 쓰라고 권합니다.",
          "Google SRE 책은 모범 절차를 미리 생각해 playbook에 적어 두면 즉흥으로 대응할 때보다 MTTR이 대략 3배 나아진다고 적습니다. **온콜** 당번이 처음 보는 알림을 받아도 같은 순서로 대응할 수 있습니다.",
          "이 장면은 기록한 실행입니다. 크래시 덤프가 데이터 디스크(16 MiB tmpfs)를 채워 기록 쓰기가 실패하는 서비스를, 스크립트로 만든 당번이 런북 다섯 단계대로 고칩니다. 명령과 쿼리 시간은 잰 값이고, 단계마다 읽고 입력하는 40초는 모델 가정입니다. 이 가정을 더해 217초에 복구되고, 마지막 단계에서 오류 카운터가 0이 되기를 16초 기다렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "당번은 먼저 이 알림에 맞는 런북을 찾아야 합니다. 그렇다면 알림이 런북을 직접 가리키면 어떨까요?",
        },
      },
      {
        keyword: "runbook_url",
        title: "알림에 런북 링크 달기",
        scene: SCENES.alert,
        body: [
          "Prometheus 알림 규칙의 annotations는 알림 설명이나 런북 링크처럼 긴 정보를 담습니다. kube-prometheus는 알림마다 **runbook_url**을 달아 runbooks.prometheus-operator.dev의 문서를 가리키고, 그 문서는 의미, 영향, 진단, 완화 순서로 씁니다.",
          "GitLab 런북 저장소는 여기 있는 알림마다 맞는 런북을 가리켜야 하고, 그렇지 않다면 할 일이 남은 것이라고 적습니다. PagerDuty는 해결 단계나 런북 링크가 없는 알림은 쓸모없다고 적습니다.",
          "이 기록에서 규칙은 for: 1m입니다. Prometheus 3.8.0은 디스크가 찬 지 62.6초 뒤에 알림을 firing으로 바꿨고, /api/v1/alerts의 알림에 runbook_url이 실려 있었습니다. promtool 테스트도 울린 알림의 runbook_url을 확인합니다.",
        ],
        note: {
          kind: "limit",
          text: "링크가 가리키는 문서는 시스템이 바뀌어도 그대로 남습니다. AWS는 시스템 변경과 자동화에 맞춰 고치지 않은 런북을 흔한 안티패턴으로 꼽습니다. 그렇다면 낡은 문서를 그대로 따르면 어떻게 될까요?",
        },
      },
      {
        keyword: "낡은 런북",
        title: "이름이 바뀐 지표를 그대로 묻는 런북",
        scene: SCENES.stale,
        body: [
          '이 기록의 **낡은 런북**은 1단계에서 예전 지표 이름 app_write_errors_total을 묻습니다. 서비스는 이제 app_writes_total{result="error"}를 냅니다. Prometheus 3.8.0은 없는 지표를 물어도 status success와 빈 결과를 돌려줬습니다.',
          "런북에는 0이면 쓰기는 정상이니 알림을 닫으라고만 적혀 있습니다. 스크립트 당번은 빈 결과를 0으로 읽고 알림을 닫았습니다. 빈 결과를 0으로 읽는다는 것은 이 실행의 가정입니다. 알림을 닫은 뒤에도 쓰기는 초당 10건씩 실패했습니다.",
          "Google SRE 워크북은 운영 환경이 바뀌면 playbook의 세부 내용이 낡는다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "적어 둔 런북은 빈 결과와 0을 구분하라고 적지 않았습니다. 그렇다면 각 단계가 기대한 답을 받았는지 코드로 확인하고, 아니면 멈추면 어떨까요?",
        },
      },
      {
        keyword: "사전 확인",
        title: "답이 이상하면 멈추는 확인 단계",
        scene: SCENES.precheck,
        body: [
          "이 기록의 runbook.ts는 단계마다 **사전 확인**을 붙여 코드로 돌립니다. 쿼리는 시리즈를 정확히 하나 돌려줘야 다음 단계로 넘어가고, 빈 결과는 지표 이름이 바뀌었거나 수집되지 않은 것으로 보고 멈춥니다.",
          "같은 낡은 쿼리로 돌리자 1단계에서 8ms 만에 멈추고 에스컬레이션하라고 알렸습니다. 디스크는 여전히 차 있지만, 알림을 잘못 닫지 않고 열린 채로 둡니다.",
        ],
        note: {
          kind: "limit",
          text: "멈추는 것은 고치는 것이 아닙니다. 지표 이름을 고친 런북 코드라면 나머지 단계도 사람 없이 돌릴 수 있을까요?",
        },
      },
      {
        keyword: "실행 가능한 런북",
        title: "런북을 코드로 돌리기",
        scene: SCENES.executable,
        body: [
          "고친 쿼리로 같은 다섯 단계를 **실행 가능한 런북**으로 돌리자 16.4초에 복구됐습니다. 그중 16.1초는 오류 카운터가 0이 되기를 기다린 시간이고, 확인과 삭제는 0.4초 안에 끝났습니다. 같은 장애에서 적어 둔 런북은 단계당 40초 모델 가정을 더해 217초였습니다.",
          "Google SRE 워크북은 playbook이 알림이 울릴 때마다 당번이 같은 명령을 치는 목록이라면 자동화하라고 권합니다. AWS는 짧고 자주 쓰는 런북부터 자동화하라고 하고, Systems Manager Automation으로 텍스트 런북을 이벤트에 반응해 도는 자동화로 바꿀 수 있다고 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "런북 코드도 테스트하고, 시스템이 바뀔 때 함께 고쳐야 합니다. 삭제처럼 되돌릴 수 없는 단계는 확인이 틀리면 피해도 자동으로 납니다. 이 기록의 런북은 .dump 파일만 지우고 records.log는 건드리지 않습니다. 원인을 모르는 장애는 런북이 아니라 AWS가 playbook이라 부르는 조사 절차로 다룹니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Runbook",
        gloss: "A document of the check and action steps to follow to achieve a specific outcome.",
      },
      {
        term: "On-call",
        gloss:
          "The person who receives alerts for a set period and starts responding within an agreed time.",
        slug: "on-call",
      },
      {
        term: "runbook_url",
        gloss:
          "The annotation on a Prometheus alerting rule that holds the address of the alert's runbook.",
      },
      {
        term: "Stale runbook",
        gloss:
          "A runbook nobody updated after the system changed, so it no longer matches the system.",
      },
      {
        term: "Pre-check",
        gloss:
          "A check that the expected answer came back before moving to the next step; otherwise stop.",
      },
      {
        term: "Executable runbook",
        gloss: "A runbook whose steps and checks are code, run instead of a person.",
      },
    ],
    chapters: [
      {
        keyword: "Runbook",
        title: "Write down the checks and actions",
        scene: SCENES.written,
        body: [
          "A **runbook** is a documented process to achieve a specific outcome. AWS calls the simplest runbook a checklist, and asks it to state the desired outcome, the tools and permissions it needs, and how to handle errors and escalate. GitLab's runbooks repository recommends the order symptoms, pre-checks, resolution, post-checks and rollback.",
          "The Google SRE book says that thinking through and recording best practices ahead of time in a playbook produces roughly a 3x improvement in MTTR compared with winging it. An **on-call** engineer seeing an alert for the first time can still respond in the same order.",
          "This scene is a recorded run. A crash dump fills the data disk (a 16 MiB tmpfs) of a service, record writes fail, and a scripted operator fixes it by the five steps of the runbook. Command and query times are measured; the 40 seconds of reading and typing per step are a model assumption. With that assumption the service recovers at 217 s, and the last step waits 16 s for the error counter to reach 0.",
        ],
        note: {
          kind: "limit",
          text: "The on-call engineer first has to find the runbook for this alert. So what if the alert pointed at the runbook itself?",
        },
      },
      {
        keyword: "runbook_url",
        title: "Link the runbook from the alert",
        scene: SCENES.alert,
        body: [
          "The annotations of a Prometheus alerting rule hold longer information such as alert descriptions or runbook links. kube-prometheus gives every alert a **runbook_url** pointing at a page on runbooks.prometheus-operator.dev, written as Meaning, Impact, Diagnosis and Mitigation.",
          "GitLab's runbooks repository says each alert there should point to the right runbook, and if it does not, there is more work to do. PagerDuty says an alert should give clear steps to resolve the problem or link to a run book, and that alerts with neither are useless.",
          "In this run the rule has for: 1m. Prometheus 3.8.0 moved the alert to firing 62.6 s after the disk filled, and the alert served at /api/v1/alerts carried its runbook_url. A promtool test also checks the runbook_url of the fired alert.",
        ],
        note: {
          kind: "limit",
          text: "The document behind the link stays as it was while the system changes. AWS lists letting runbooks drift out of sync with system changes and automation as a common anti-pattern. So what happens when someone follows a stale one?",
        },
      },
      {
        keyword: "Stale runbook",
        title: "A runbook that asks for a renamed metric",
        scene: SCENES.stale,
        body: [
          'The **stale runbook** in this run asks, in step 1, for the old metric name app_write_errors_total. The service now exposes app_writes_total{result="error"}. Asked for a metric that does not exist, Prometheus 3.8.0 answered with status success and an empty result.',
          "The runbook only says that if the value is 0, writes are fine and the alert can be resolved. The scripted operator read the empty result as 0 and resolved the alert; reading an empty result as 0 is this run's assumption. After the alert was resolved, writes kept failing at 10 per second.",
          "The Google SRE workbook notes that playbook details go out of date as production changes.",
        ],
        note: {
          kind: "limit",
          text: "The written runbook never says to tell an empty result from 0. So what if code checked that each step got the answer it expected, and stopped otherwise?",
        },
      },
      {
        keyword: "Pre-check",
        title: "Stop when the answer looks wrong",
        scene: SCENES.precheck,
        body: [
          "The runbook.ts in this run puts a **pre-check** on every step and runs the steps as code. A query must return exactly one series before the next step runs; an empty result means the metric was renamed or is not scraped, and the run stops.",
          "Run with the same stale query, it stopped at step 1 after 8 ms and said to escalate. The disk is still full, but the alert stays open instead of being resolved by mistake.",
        ],
        note: {
          kind: "limit",
          text: "Stopping is not fixing. With the metric name corrected in the runbook code, could the remaining steps run without a person?",
        },
      },
      {
        keyword: "Executable runbook",
        title: "Run the runbook as code",
        scene: SCENES.executable,
        body: [
          "With the query corrected, the same five steps as an **executable runbook** recovered the service in 16.4 s. 16.1 s of that was waiting for the error counter to reach 0; the checks and the delete took under 0.4 s. For the same failure the written runbook took 217 s, with the model's 40 s per step.",
          "The Google SRE workbook recommends implementing automation when a playbook is a deterministic list of commands the on-call engineer runs every time a particular alert fires. AWS says to start automating with runbooks that are short and frequently used, and that Systems Manager Automation can turn flat text runbooks into automations run in response to events.",
        ],
        note: {
          kind: "cost",
          text: "Runbook code needs tests and has to change with the system. A step that cannot be undone, such as a delete, does its damage automatically when a check is wrong; the runbook in this run deletes only .dump files and never touches records.log. Incidents with an unknown cause need an investigation procedure, which AWS calls a playbook, not a runbook.",
        },
      },
    ],
  },
};
