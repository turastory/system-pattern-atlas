import type { Locale } from "@/shared/i18n/locale";

/** Words on the n-plus-one scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "N+1 쿼리 실행 기록",
    header: {
      lazy: "글과 작성자 불러오기, 왕복 약 0.4ms",
      rtt: "글마다 작성자 쿼리, 왕복 약 3.5ms",
      stat: "글 100개를 불러온 뒤 pg_stat_statements",
      join: "글 100개, 왕복 약 3.5ms, 처음 30ms",
      preload: "글 100개, 왕복 약 3.5ms",
    },
    lanes: {
      lazy: ["글 10개", "글 100개"],
      join: ["글마다 쿼리", "JOIN 한 번"],
      preload: ["JOIN 한 번", "IN 쿼리 두 번"],
    },
    posts: (count: number) => `글 ${count}개`,
    queries: (count: number) => `쿼리 ${count}`,
    calls: "calls",
    meanExec: (ms: string) => `서버 실행 평균 ${ms}`,
    client: (ms: string) => `클라이언트가 기다린 시간 ${ms}`,
    many: "작성자 20명과 글 전부, 받은 바이트",
    manyRows: ["JOIN 한 번", "쿼리 두 번"],
    unit: { s: "초", ms: "ms" },
  },
  en: {
    title: "N+1 query runs",
    header: {
      lazy: "Loading posts and authors, round trip about 0.4 ms",
      rtt: "An author query per post, round trip about 3.5 ms",
      stat: "pg_stat_statements after loading 100 posts",
      join: "100 posts, round trip about 3.5 ms, first 30 ms",
      preload: "100 posts, round trip about 3.5 ms",
    },
    lanes: {
      lazy: ["10 posts", "100 posts"],
      join: ["query per post", "one JOIN"],
      preload: ["one JOIN", "two queries with IN"],
    },
    posts: (count: number) => `${count} posts`,
    queries: (count: number) => `${count} quer${count === 1 ? "y" : "ies"}`,
    calls: "calls",
    meanExec: (ms: string) => `server mean ${ms}`,
    client: (ms: string) => `client waited ${ms}`,
    many: "20 authors with every post, bytes received",
    manyRows: ["one JOIN", "two queries"],
    unit: { s: " s", ms: " ms" },
  },
} as const satisfies Record<Locale, unknown>;
