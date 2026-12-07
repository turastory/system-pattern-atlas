import type {
  Case,
  SceneId,
  Strategy,
} from "@/entities/pattern/catalog/burn-rate-alert/simulation";
import { hms } from "@/entities/pattern/catalog/burn-rate-alert/stage";
import type { Locale } from "@/shared/i18n/locale";

const ko = (seconds: number) => {
  const { h, m, s } = hms(seconds);
  return (
    [h ? `${h}시간` : "", m ? `${m}분` : "", s ? `${s}초` : ""].filter(Boolean).join(" ") || "0초"
  );
};
const en = (seconds: number) => {
  const { h, m, s } = hms(seconds);
  return (
    [h ? `${h} h` : "", m ? `${m} min` : "", s ? `${s} s` : ""].filter(Boolean).join(" ") || "0 s"
  );
};

/** Words on the burn-rate-alert scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "99.9% SLO 알림 방식 로컬 실행 기록",
    thumbTitle: "30분 장애에 1시간 창만 쓴 알림과 5분 창을 더한 알림",
    header: {
      threshold: "24시간 동안 요청 0.09%가 실패(SLO 안), 10분 오류율 0.1% 임계값",
      single: "30분 동안 요청 20%가 실패, 1시간 소진율 14.4",
      leak: "8시간 동안 요청 0.8%가 실패(소진율 8)",
      multiwindow: "같은 30분 장애, 짧은 창을 더할 때",
      matrix: "사례마다 알림이 울리기까지와 멈추기까지",
    } satisfies Record<SceneId, string>,
    strategy: {
      threshold: "10분 ≥0.1%",
      single: "1h >14.4x",
      multiburn: "1h 또는 6h",
      fastpair: "1h+5m",
      multiwindow: "규칙 전체",
    } satisfies Record<Strategy, string>,
    case: {
      sharp: "30분 20%",
      leak: "8시간 0.8%",
      spike: "3분 5%",
      steady: "24시간 0.09%",
    } satisfies Record<Case, string>,
    ratio: (w: string) => `${w} 오류율`,
    line: (label: string) => label,
    pages: (n: number) => `켜진 횟수 ${n}`,
    sloMet: (ratio: string) => `24시간 오류율 ${ratio}, SLO 지킴`,
    detect: (s: number) => `울림 +${ko(s)}`,
    reset: (s: number) => `멈춤 끝난 뒤 ${ko(s)}`,
    never: "울리지 않음",
    beyond: (s: number) => `끝난 뒤 ${ko(s)}까지`,
    budget: (share: string) => `그때까지 쓴 예산 ${share}`,
    spent: (share: string) => `쓴 예산 ${share}`,
    axisMin: (m: number) => `${m}분`,
    axisH: (h: number) => `${h}시간`,
    duration: ko,
    columns: { detect: "울림", reset: "멈춤", pages: "횟수" },
    none: "-",
  },
  en: {
    title: "Alert strategies for a 99.9% SLO, local run",
    thumbTitle: "A 30-minute outage: a 1h window alone, and with a 5m window",
    header: {
      threshold: "24 h at 0.09% errors (within SLO), 10m threshold 0.1%",
      single: "20% of requests fail for 30 min, 1h burn rate 14.4",
      leak: "0.8% of requests fail for 8 h (burn rate 8)",
      multiwindow: "Same 30-minute outage, with short windows",
      matrix: "Per case: time to fire and time to stop",
    } satisfies Record<SceneId, string>,
    strategy: {
      threshold: "10m ≥0.1%",
      single: "1h >14.4x",
      multiburn: "1h or 6h",
      fastpair: "1h+5m",
      multiwindow: "full rule",
    } satisfies Record<Strategy, string>,
    case: {
      sharp: "30 min 20%",
      leak: "8 h 0.8%",
      spike: "3 min 5%",
      steady: "24 h 0.09%",
    } satisfies Record<Case, string>,
    ratio: (w: string) => `${w} errors`,
    line: (label: string) => label,
    pages: (n: number) => `fired ${n} times`,
    sloMet: (ratio: string) => `24 h error ratio ${ratio}, SLO met`,
    detect: (s: number) => `fires +${en(s)}`,
    reset: (s: number) => `stops ${en(s)} after`,
    never: "never fires",
    beyond: (s: number) => `until ${en(s)} after`,
    budget: (share: string) => `budget spent by then ${share}`,
    spent: (share: string) => `budget spent ${share}`,
    axisMin: (m: number) => `${m} min`,
    axisH: (h: number) => `${h} h`,
    duration: en,
    columns: { detect: "fires", reset: "stops", pages: "times" },
    none: "-",
  },
} as const satisfies Record<Locale, unknown>;
