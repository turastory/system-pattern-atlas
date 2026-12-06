import type { Locale } from "@/shared/i18n/locale";

/** Words on the horizontal-scaling scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "수평 확장과 수직 확장 실행 기록",
    header: {
      vertical: "인스턴스 하나에 vCPU 1, 2, 3개",
      scale: "vCPU 하나짜리 인스턴스 1, 2, 3개, nginx 뒤",
      shared: "같은 인스턴스, 요청마다 PostgreSQL 쿼리 하나",
      usl: "인스턴스 하나 대비 처리량, 점은 측정, 선은 USL",
      session: "200명이 로그인 뒤 /me 10번, 성공과 401",
    },
    vcpu: (n: number) => `vCPU ${n}`,
    instances: (n: number) => `인스턴스 ${n}`,
    rpsP50: (rps: string, p50: string) => `${rps}/s, p50 ${p50}ms`,
    pg: "PostgreSQL",
    lb: "nginx",
    seriesScale: "CPU만",
    seriesShared: "DB 공유",
    ideal: "N배",
    fitScale: (beta: string) => `α 0, β ${beta}`,
    fitShared: (alpha: string, beta: string, peak: string) =>
      `α ${alpha}, β ${beta}, 정점 ${peak}개`,
    axisN: "인스턴스 수",
    sessions: {
      "memory-1": "메모리, 1개",
      "memory-2": "메모리, 2개",
      "memory-3": "메모리, 3개",
      "iphash-3": "메모리, 3개, ip_hash",
      "pg-3": "PostgreSQL, 3개",
    },
    okFail: (ok: string, fail: string) => `${ok} 성공, ${fail} 401`,
    oneInstance: "한 인스턴스에 몰림",
    thumb: { rps: "요청/초" },
  },
  en: {
    title: "Horizontal and vertical scaling runs",
    header: {
      vertical: "One instance on 1, 2 and 3 vCPUs",
      scale: "1, 2 and 3 one-vCPU instances behind nginx",
      shared: "Same instances, one PostgreSQL query per request",
      usl: "Throughput over one instance: dots measured, lines USL",
      session: "200 users log in, then call /me 10 times",
    },
    vcpu: (n: number) => `${n} vCPU`,
    instances: (n: number) => `${n} ${n === 1 ? "instance" : "instances"}`,
    rpsP50: (rps: string, p50: string) => `${rps}/s, p50 ${p50} ms`,
    pg: "PostgreSQL",
    lb: "nginx",
    seriesScale: "CPU only",
    seriesShared: "shared DB",
    ideal: "N times",
    fitScale: (beta: string) => `α 0, β ${beta}`,
    fitShared: (alpha: string, beta: string, peak: string) =>
      `α ${alpha}, β ${beta}, peak at ${peak}`,
    axisN: "instances",
    sessions: {
      "memory-1": "memory, 1",
      "memory-2": "memory, 2",
      "memory-3": "memory, 3",
      "iphash-3": "memory, 3, ip_hash",
      "pg-3": "PostgreSQL, 3",
    },
    okFail: (ok: string, fail: string) => `${ok} ok, ${fail} 401`,
    oneInstance: "all on one instance",
    thumb: { rps: "req/s" },
  },
} as const satisfies Record<Locale, unknown>;
