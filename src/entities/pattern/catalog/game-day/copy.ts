import type { RunId } from "@/entities/pattern/catalog/game-day/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the game-day scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "게임 데이 실험 기록",
    thumbTitle:
      "같은 설정 오류를 넣은 두 실험: 고치기 전에는 알림이 대기에 머물고, 고친 뒤에는 울립니다",
    run: {
      "gd/kill": "인스턴스 하나 종료, 초당 100건",
      "gd/burst": "설정 오류로 절반 실패, for: 5m",
      "gd/overload": "인스턴스 하나 종료, 초당 300건",
      "gd/rerun": "같은 설정 오류, for: 1m",
    } satisfies Record<RunId, string>,
    plan: "장애 역할극: 설정 오류로 절반 실패",
    users: "사용자 요청(초당 성공/실패)",
    alert: (name: string) => `알림 ${name}`,
    actions: "조치",
    seconds: (s: number) => `${s}초`,
    failed: (n: number) => `실패 ${n.toLocaleString("ko-KR")}`,
    deadline: "가설 기한",
    event: {
      inject: "장애 주입",
      runbook: "런북 단계: 인스턴스 다시 시작",
      revert: "장애 되돌림",
      abort: "중단 조건 충족: 인스턴스 다시 시작",
      pending: "알림 대기(pending)",
      firing: "알림 울림(firing)",
    },
    verdict: {
      pass: (s: number) => `가설대로: 주입 ${s}초 뒤 알림`,
      fail: () => "빈틈: 알림이 끝내 울리지 않음",
      aborted: (s: number) => `중단: 주입 ${s}초 뒤 복구`,
    },
    planEnd: (alert: string, s: number) => `예상: 주입 ${s}초 안에 ${alert} 울림`,
  },
  en: {
    title: "Game day experiment record",
    thumbTitle:
      "Two experiments with the same bad config: before the fix the alert stays pending, after it the alert fires",
    run: {
      "gd/kill": "Kill one instance, 100 req/s",
      "gd/burst": "Bad config, half failing, for: 5m",
      "gd/overload": "Kill one instance, 300 req/s",
      "gd/rerun": "Same bad config, for: 1m",
    } satisfies Record<RunId, string>,
    plan: "Role play: bad config, half failing",
    users: "User requests (ok/failed per second)",
    alert: (name: string) => `Alert ${name}`,
    actions: "Actions",
    seconds: (s: number) => `${s} s`,
    failed: (n: number) => `failed ${n.toLocaleString("en-US")}`,
    deadline: "deadline",
    event: {
      inject: "fault injected",
      runbook: "runbook step: start the instance",
      revert: "fault reverted",
      abort: "abort condition met: start the instance",
      pending: "alert pending",
      firing: "alert firing",
    },
    verdict: {
      pass: (s: number) => `as expected: paged ${s} s after the fault`,
      fail: () => "gap: the alert never fired",
      aborted: (s: number) => `aborted: restored ${s} s after the fault`,
    },
    planEnd: (alert: string, s: number) => `expected: ${alert} fires within ${s} s`,
  },
} as const satisfies Record<Locale, unknown>;
