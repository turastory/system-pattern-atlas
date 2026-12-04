import type {
  BookingStatus,
  Ending,
  Service,
} from "@/entities/pattern/catalog/compensating-transaction/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the compensating transaction stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "보상 트랜잭션 시뮬레이션",
    coordinator: "여행 워크플로",
    services: {
      flight: "항공",
      hotel: "호텔",
      car: "렌터카",
      mail: "메일",
    } satisfies Record<Service, string>,
    /** One letter per step in the progress log. */
    short: { flight: "항", hotel: "호", car: "차", mail: "메" } satisfies Record<Service, string>,
    status: { none: "-", BOOKED: "예약", CANCELLED: "취소" } satisfies Record<
      BookingStatus,
      string
    >,
    refund: (amounts: readonly number[]) => `환불 ${amounts.join("+")}`,
    mail: (confirmations: number) => `확인 ${confirmations}`,
    notices: (count: number) => `취소 안내 ${count}`,
    log: "진행 기록",
    coordinatorState: { running: "진행", compensating: "보상 중", down: "중단", ended: "끝" },
    caption: {
      step: (service: string) => `${service} 예약`,
      refused: (service: string) => `${service} 거절`,
      timeout: (service: string) => `${service} 응답 없음`,
      compensate: (service: string, attempt: number) =>
        attempt > 0 ? `${service} 취소, 재시도 ${attempt}` : `${service} 취소`,
      notice: "취소 안내 메일",
      mailSent: "확인 메일 발송",
      error: (service: string) => `${service} 취소 오류`,
      duplicate: (service: string) => `${service}: 처리한 키`,
      noop: (service: string) => `${service}: 예약 없음, 그대로`,
      crash: "워크플로 중단",
      resume: "기록에서 재개",
    },
    endings: {
      compensated: "보상 완료",
      apologized: "보상 완료, 안내 메일 발송",
      orphan: "예약이 남음",
      "double-refund": "이중 환불",
    } satisfies Record<Ending, string>,
  },
  en: {
    title: "Compensating transaction simulation",
    coordinator: "Trip workflow",
    services: {
      flight: "Flight",
      hotel: "Hotel",
      car: "Car",
      mail: "Mail",
    } satisfies Record<Service, string>,
    short: { flight: "F", hotel: "H", car: "C", mail: "M" } satisfies Record<Service, string>,
    status: { none: "-", BOOKED: "BOOKED", CANCELLED: "CANCELLED" } satisfies Record<
      BookingStatus,
      string
    >,
    refund: (amounts: readonly number[]) => `refund ${amounts.join("+")}`,
    mail: (confirmations: number) => `sent ${confirmations}`,
    notices: (count: number) => `notice ${count}`,
    log: "Progress log",
    coordinatorState: {
      running: "running",
      compensating: "compensating",
      down: "down",
      ended: "ended",
    },
    caption: {
      step: (service: string) => `book ${service}`,
      refused: (service: string) => `${service} refused`,
      timeout: (service: string) => `${service} no reply`,
      compensate: (service: string, attempt: number) =>
        attempt > 0 ? `cancel ${service}, retry ${attempt}` : `cancel ${service}`,
      notice: "cancellation notice",
      mailSent: "confirmation mailed",
      error: (service: string) => `${service} cancel error`,
      duplicate: (service: string) => `${service}: key seen`,
      noop: (service: string) => `${service}: nothing booked`,
      crash: "workflow down",
      resume: "resumed from log",
    },
    endings: {
      compensated: "Compensated",
      apologized: "Compensated, notice sent",
      orphan: "Booking left over",
      "double-refund": "Refunded twice",
    } satisfies Record<Ending, string>,
  },
} as const satisfies Record<Locale, unknown>;
