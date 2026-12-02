import type { ClientName } from "@/entities/pattern/catalog/eventual-consistency/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the eventual consistency stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "최종 일관성 시뮬레이션",
    clients: { writer: "작성자", A: "리더 A", B: "리더 B" } satisfies Record<ClientName, string>,
    acked: "확인된 쓰기",
    readValue: (value: string) => `읽음 ${value}`,
    stale: "옛 값 읽기",
    back: (count: number) => `뒤로 감 ${count}`,
    phases: { replicating: "복제 중", converged: "수렴" },
  },
  en: {
    title: "Eventual consistency simulation",
    clients: { writer: "Writer", A: "Reader A", B: "Reader B" } satisfies Record<
      ClientName,
      string
    >,
    acked: "Acknowledged",
    readValue: (value: string) => `read ${value}`,
    stale: "Stale reads",
    back: (count: number) => `went back ${count}`,
    phases: { replicating: "Replicating", converged: "Converged" },
  },
} as const satisfies Record<Locale, unknown>;
