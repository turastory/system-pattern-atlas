import type { SceneId } from "@/entities/pattern/catalog/graceful-shutdown/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the graceful-shutdown scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "정상 종료 로컬 실행 기록",
    header: {
      exit: "파드 3개, 300ms POST 초당 150건, 3초에 파드 하나 삭제",
      drain: "같은 부하, preStop 없이 SIGTERM에 Shutdown",
      prestop: "같은 부하, preStop 5초 뒤 Shutdown",
      keepalive: "같은 부하를 유지 연결로, preStop 5초",
      grace: "6초 걸리는 POST 초당 20건, preStop 2초",
    } satisfies Record<SceneId, string>,
    rows: {
      exit: "SIGTERM에 바로 종료",
      drain: "SIGTERM에 Shutdown",
      prestop: "preStop 5초, Shutdown",
      kaExit: "preStop 5초, 바로 종료",
      kaDrain: "preStop 5초, Shutdown",
      cut: "Shutdown 제한 2초",
      kill: "유예 시간 4초",
      ok: "제한 20초, 유예 30초",
    },
    marker: { delete: "삭제", sigterm: "SIGTERM", exit: "종료", kill: "SIGKILL" },
    failed: (n: string) => `실패 ${n}건`,
    strip: "삭제된 파드가 처리 중인 요청",
    thumb: { failed: "실패 0" },
  },
  en: {
    title: "Graceful shutdown local runs",
    header: {
      exit: "3 Pods, 150 POST/s of 300 ms, one Pod deleted at 3 s",
      drain: "Same load, Shutdown at SIGTERM, no preStop",
      prestop: "Same load, preStop 5 s, then Shutdown",
      keepalive: "Same load over keep-alive connections, preStop 5 s",
      grace: "20 POST/s of 6 s each, preStop 2 s",
    } satisfies Record<SceneId, string>,
    rows: {
      exit: "exits at SIGTERM",
      drain: "Shutdown at SIGTERM",
      prestop: "preStop 5 s, Shutdown",
      kaExit: "preStop 5 s, then exits",
      kaDrain: "preStop 5 s, Shutdown",
      cut: "Shutdown timeout 2 s",
      kill: "grace period 4 s",
      ok: "timeout 20 s, grace 30 s",
    },
    marker: { delete: "deleted", sigterm: "SIGTERM", exit: "exit", kill: "SIGKILL" },
    failed: (n: string) => `${n} failed`,
    strip: "requests in the deleted Pod",
    thumb: { failed: "0 failed" },
  },
} as const satisfies Record<Locale, unknown>;
