import type {
  IncidentEventKind,
  ItemId,
  VariantId,
} from "@/entities/pattern/catalog/blameless-postmortem/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the blameless-postmortem scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "비난 없는 회고 시뮬레이션",
    thumbTitle:
      "같은 장애의 두 후속 조치: 사람을 탓한 회고는 6주차에 장애가 되풀이되고, 기여 요인을 추적한 회고는 막습니다",
    variant: {
      none: "회고 없이 고치고 넘어감",
      blame: "사람을 원인으로 적은 회고",
      untracked: "기여 요인, 추적 없음",
      tracked: "기여 요인, 우선순위로 추적",
    } satisfies Record<VariantId, string>,
    item: {
      B1: "운영자 재교육",
      B2: "알림 개선",
      A1: "통합 테스트",
      A2: "한 대 먼저 배포",
      A3: "빠른 호출 알림",
      A4: "롤백 명령 한 줄",
    } satisfies Record<ItemId, string>,
    week: (w: number) => `${w}주`,
    incidents: "장애",
    noItems: "액션 아이템 없음",
    counts: (open: number, closed: number) => `열림 ${open}, 닫힘 ${closed}`,
    failed: (n: number) => n.toLocaleString("ko-KR"),
    blocked: "막힘",
    closed: (item: string) => `${item} 닫힘`,
    recurrence: "6주차: 다른 사람이 같은 설정을 배포",
    outcome: {
      repeat: (n: number) => `6주차 재발: 실패 ${n.toLocaleString("ko-KR")}건(처음과 같음)`,
      smaller: (n: number) => `6주차 재발: 실패 약 ${n.toLocaleString("ko-KR")}건`,
      blocked: () => "6주차 배포는 통합 테스트에서 멈춤",
    },
    incident: {
      title: "기록한 장애: 설정 push 뒤 주문 실패",
      users: "사용자 요청(초당 성공/실패)",
      timeline: "타임라인",
      seconds: (s: number) => `${s}초`,
      failed: (n: number) => `실패 ${n.toLocaleString("ko-KR")}`,
      event: {
        push: "운영자가 pricing_v2를 두 대에 push",
        pending: "ErrorRatioHigh 대기(pending)",
        firing: "ErrorRatioHigh 울림(firing)",
        rollback: "당번이 설정을 되돌림",
      } satisfies Record<IncidentEventKind, string>,
      end: (failed: number, total: number, detect: number) =>
        `영향: ${total.toLocaleString("ko-KR")}건 중 ${failed.toLocaleString("ko-KR")}건 실패, 탐지 ${detect}초`,
    },
  },
  en: {
    title: "Blameless postmortem simulation",
    thumbTitle:
      "Two follow-ups of the same incident: after a blaming postmortem it happens again in week 6; with contributing factors tracked it is stopped",
    variant: {
      none: "Fixed, no postmortem",
      blame: "Postmortem blaming a person",
      untracked: "Contributing factors, untracked",
      tracked: "Contributing factors, tracked by priority",
    } satisfies Record<VariantId, string>,
    item: {
      B1: "Retrain operator",
      B2: "Improve alerting",
      A1: "Integration test",
      A2: "Staged push",
      A3: "Fast page",
      A4: "Rollback command",
    } satisfies Record<ItemId, string>,
    week: (w: number) => `wk ${w}`,
    incidents: "Incidents",
    noItems: "no action items",
    counts: (open: number, closed: number) => `open ${open}, closed ${closed}`,
    failed: (n: number) => n.toLocaleString("en-US"),
    blocked: "stopped",
    closed: (item: string) => `${item} closed`,
    recurrence: "week 6: someone else pushes the same config",
    outcome: {
      repeat: (n: number) => `week 6 repeat: ${n.toLocaleString("en-US")} failed, as before`,
      smaller: (n: number) => `week 6 repeat: about ${n.toLocaleString("en-US")} failed`,
      blocked: () => "week 6 push stopped by the integration test",
    },
    incident: {
      title: "Recorded incident: orders failing after a config push",
      users: "User requests (ok/failed per second)",
      timeline: "Timeline",
      seconds: (s: number) => `${s} s`,
      failed: (n: number) => `failed ${n.toLocaleString("en-US")}`,
      event: {
        push: "operator pushes pricing_v2 to both",
        pending: "ErrorRatioHigh pending",
        firing: "ErrorRatioHigh firing",
        rollback: "on-call rolls the config back",
      } satisfies Record<IncidentEventKind, string>,
      end: (failed: number, total: number, detect: number) =>
        `impact: ${failed.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} failed, detected in ${detect} s`,
    },
  },
} as const satisfies Record<Locale, unknown>;
