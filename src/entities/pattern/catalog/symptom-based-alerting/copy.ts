import type {
  Incident,
  SceneId,
} from "@/entities/pattern/catalog/symptom-based-alerting/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the symptom-based-alerting scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "원인 알림과 증상 알림 로컬 실행 기록",
    thumbTitle: "장애 셋에서 사용자 오류율, 원인 알림, 증상 알림",
    header: {
      cpu: "40초부터 60초 동안 복제본 1이 CPU를 90% 씀",
      replica: "240초부터 60초 동안 복제본 2의 프로세스가 죽음",
      dep: "140초부터 60초 동안 의존 서비스가 조회 30%에 503",
      matrix: "장애마다 사용자가 받은 오류와 울린 페이지",
    } satisfies Record<SceneId, string>,
    userErrors: "사용자 오류율",
    thumbErrors: "오류율",
    userP99: "사용자 p99",
    cpu: (name: string) => `${name} CPU`,
    up: (name: string) => `${name} up`,
    served: (name: string) => `${name} 처리/초`,
    replica: (n: number) => `복제본 ${n}`,
    dep: "의존 서비스",
    causePage: "원인 페이지",
    symptomPage: "증상 페이지",
    kind: { cause: "원인", symptom: "증상" },
    incident: { cpu: "CPU 높음", dep: "의존 서비스 503", replica: "복제본 다운" } satisfies Record<
      Incident,
      string
    >,
    paged: (alert: string, s: number) => `${alert} 페이지, 시작 ${s}초 뒤`,
    noPage: "페이지 없음",
    usersBad: (bad: number, sent: number) =>
      `사용자 오류 ${bad.toLocaleString("en-US")}/${sent.toLocaleString("en-US")}건`,
    columns: { users: "사용자 오류", cause: "원인", symptom: "증상" },
    axisS: (s: number) => `${s}초`,
  },
  en: {
    title: "Cause alerts and symptom alerts, local run",
    thumbTitle: "User error ratio, cause alerts and symptom alerts over three incidents",
    header: {
      cpu: "From 40 s for 60 s, replica 1 keeps its CPU 90% busy",
      replica: "From 240 s for 60 s, replica 2's process is dead",
      dep: "From 140 s for 60 s, the dependency answers 503 to 30%",
      matrix: "Per incident: errors users got, and pages sent",
    } satisfies Record<SceneId, string>,
    userErrors: "user errors",
    thumbErrors: "errors",
    userP99: "user p99",
    cpu: (name: string) => `${name} CPU`,
    up: (name: string) => `${name} up`,
    served: (name: string) => `${name} req/s`,
    replica: (n: number) => `replica ${n}`,
    dep: "dependency",
    causePage: "cause page",
    symptomPage: "symptom page",
    kind: { cause: "cause", symptom: "symptom" },
    incident: { cpu: "CPU high", dep: "dependency 503s", replica: "replica down" } satisfies Record<
      Incident,
      string
    >,
    paged: (alert: string, s: number) => `${alert} paged ${s} s in`,
    noPage: "no page",
    usersBad: (bad: number, sent: number) =>
      `user errors ${bad.toLocaleString("en-US")}/${sent.toLocaleString("en-US")}`,
    columns: { users: "user errors", cause: "cause", symptom: "symptom" },
    axisS: (s: number) => `${s} s`,
  },
} as const satisfies Record<Locale, unknown>;
