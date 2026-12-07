import type { Locale } from "@/shared/i18n/locale";

/** Words on the runbook scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "런북 실행 기록: 데이터 디스크가 찬 서비스",
    thumbTitle: "같은 장애를 적어 둔 런북으로 고칠 때와 실행 가능한 런북으로 고칠 때의 단계별 시간",
    step: {
      s1: "1 오류 확인",
      s2: "2 디스크 확인",
      s3: "3 원인 찾기",
      s4: "4 덤프 삭제",
      s5: "5 복구 확인",
    },
    seconds: (s: number) => `${s}초`,
    legend: { operator: "읽고 입력(모델)", command: "명령 실행", wait: "복구 대기", fail: "실패" },
    status: {
      ok: "",
      fail: "시리즈 없음, 멈춤",
      misread: "빈 결과를 0으로 읽음",
      skipped: "",
    },
    outcome: {
      fixed: (s: number) => `${s}초에 복구`,
      resolved_as_false_alarm: (rate: number) => `오경보로 닫음, 쓰기 실패 초당 ${rate}건 계속`,
      stopped: () => "1단계에서 멈추고 에스컬레이션",
    },
    alert: {
      condition: "쓰기 실패",
      state: "알림 상태",
      pending: "pending",
      firing: "firing",
      firedAt: (s: number) => `${s}초에 firing`,
    },
    errorsRow: "쓰기 실패",
  },
  en: {
    title: "Runbook runs: a service whose data disk filled up",
    thumbTitle: "Time per step for the same fix, by a written runbook and by an executable one",
    step: {
      s1: "1 confirm",
      s2: "2 check disk",
      s3: "3 find cause",
      s4: "4 delete dump",
      s5: "5 verify",
    },
    seconds: (s: number) => `${s} s`,
    legend: {
      operator: "read and type (model)",
      command: "command",
      wait: "waiting",
      fail: "failed",
    },
    status: {
      ok: "",
      fail: "no series, stopped",
      misread: "empty read as 0",
      skipped: "",
    },
    outcome: {
      fixed: (s: number) => `fixed at ${s} s`,
      resolved_as_false_alarm: (rate: number) =>
        `closed as a false alarm, ${rate} failed writes/s go on`,
      stopped: () => "stopped at step 1, escalated",
    },
    alert: {
      condition: "write errors",
      state: "alert state",
      pending: "pending",
      firing: "firing",
      firedAt: (s: number) => `firing at ${s} s`,
    },
    errorsRow: "write errors",
  },
} as const satisfies Record<Locale, unknown>;
