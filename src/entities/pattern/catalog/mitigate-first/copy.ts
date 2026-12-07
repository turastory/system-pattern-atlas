import type { SceneId } from "@/entities/pattern/catalog/mitigate-first/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the mitigate-first scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "원인보다 완화 먼저 로컬 실행 기록",
    header: {
      debug: "100 req/s, 5초에 v2, 15초부터 원인 조사",
      rollback: "같은 v2, 15초에 조사만 하거나 롤백",
      generic: "같은 v2를 15초에 다루는 세 가지 방법",
      drain: "인스턴스 3개, 150 req/s, mf-c만 실패",
      overload: "인스턴스 3개, 380 req/s, mf-c만 실패",
      forward: "플래그를 끈 뒤 원인 찾고 v2.1 배포",
    } satisfies Record<SceneId, string>,
    rows: {
      debug: "원인부터 찾기",
      rollback: "롤백 먼저",
      flag: "플래그 끄기 먼저",
      drainLight: "mf-c 드레인",
      drainHeavy: "mf-c 드레인",
      upsize: "mf-d 추가 뒤 드레인",
    },
    marker: {
      release: "v2",
      respond: "조사",
      cause: "원인 찾음",
      forward: "v2.1",
      rollback: "롤백",
      flag: "끔",
      fault: "결함",
      drain: "드레인",
      added: "+mf-d",
    },
    failedIn: (n: string, s: string) => `실패 ${n}건, ${s}초`,
    failedAfter: (n: string) => `드레인 뒤 실패 ${n}건`,
    legend: { served: "성공", failed: "500", shed: "503" },
  },
  en: {
    title: "Mitigate before root cause, local runs",
    header: {
      debug: "100 req/s, v2 at 5 s, investigating from 15 s",
      rollback: "The same v2: only investigate, or roll back at 15 s",
      generic: "The same v2 handled three ways at 15 s",
      drain: "3 instances, 150 req/s, only mf-c fails",
      overload: "3 instances, 380 req/s, only mf-c fails",
      forward: "Flag off, then find the cause and ship v2.1",
    } satisfies Record<SceneId, string>,
    rows: {
      debug: "debug first",
      rollback: "roll back first",
      flag: "flag off first",
      drainLight: "drain mf-c",
      drainHeavy: "drain mf-c",
      upsize: "add mf-d, then drain",
    },
    marker: {
      release: "v2",
      respond: "debug",
      cause: "cause found",
      forward: "v2.1",
      rollback: "rollback",
      flag: "off",
      fault: "fault",
      drain: "drain",
      added: "+mf-d",
    },
    failedIn: (n: string, s: string) => `${n} failed, ${s} s`,
    failedAfter: (n: string) => `${n} failed after drain`,
    legend: { served: "ok", failed: "500", shed: "503" },
  },
} as const satisfies Record<Locale, unknown>;
