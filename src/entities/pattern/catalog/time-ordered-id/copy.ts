import type { Scheme } from "@/entities/pattern/catalog/time-ordered-id/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the time-ordered id scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "시간순 ID 시뮬레이션",
    scheme: {
      sequence: "DB 시퀀스",
      random: "UUIDv4 (무작위)",
      time: "UUIDv7",
      "time-counter": "UUIDv7 + 카운터",
    } satisfies Record<Scheme, string>,
    clock: (offset: number) => `시계 ${offset}ms`,
    index: "기본 키 인덱스의 리프 페이지",
    caption: (node: string, order: number) => `${node}가 ${order}번째 ID를 만듦`,
    outcome: (pages: number, fill: number, out: number | null) =>
      `페이지 ${pages}개, 채움 ${fill}%${out === null ? "" : `, 순서 어긋남 ${out}`}`,
    pg: {
      title: "PostgreSQL 18 기본 키 인덱스 실행 기록",
      header: (version: string) => `PostgreSQL ${version}, 행 100만 개`,
      size: (mb: string, density: string) => `${mb}MB, 밀도 ${density}%`,
      order: "10만 개 연속 생성, 앞 ID보다 작은 ID",
      outcome: "uuidv4 인덱스가 가장 크고 성김",
    },
  },
  en: {
    title: "Time-ordered ID simulation",
    scheme: {
      sequence: "DB sequence",
      random: "UUIDv4 (random)",
      time: "UUIDv7",
      "time-counter": "UUIDv7 + counter",
    } satisfies Record<Scheme, string>,
    clock: (offset: number) => `clock ${offset}ms`,
    index: "Leaf pages of the primary key index",
    caption: (node: string, order: number) => `${node} makes id ${order}`,
    outcome: (pages: number, fill: number, out: number | null) =>
      `${pages} pages, ${fill}% full${out === null ? "" : `, ${out} out of order`}`,
    pg: {
      title: "PostgreSQL 18 primary key index run",
      header: (version: string) => `PostgreSQL ${version}, 1M rows`,
      size: (mb: string, density: string) => `${mb}MB, ${density}% dense`,
      order: "100k made in a row, smaller than the one before",
      outcome: "The uuidv4 index is largest and sparsest",
    },
  },
} as const satisfies Record<Locale, unknown>;
