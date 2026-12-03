import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/sliding-window.tsv
// Redis Lua 스크립트는 research/verify/sliding-window/run.sh가 redis:7.4(7.4.12)에서 실행해 기록하고,
// src/snippets/sliding-window/redisLog.test.ts가 같은 요청 시각을 TypeScript 로그에 넣어 결정을 비교합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "창 경계의 몰림까지 한도 안에 묶어야 할 때. 고정 윈도는 경계 직전과 직후에 한도를 한 번씩 써서 짧은 시간에 2배까지 통과시킵니다. Figma는 분당 5건 한도에서 11:00:59와 11:01:00에 5건씩 보내 1분 안에 10건이 통과하는 예를 듭니다.",
    "키가 많아 키마다 작은 상태만 둘 수 있을 때. 슬라이딩 윈도 카운터는 카운터마다 숫자 두 개만 둡니다. Cloudflare는 270,000개 출처의 요청 4억 건으로 이 근사를 확인했고, 잘못 허용하거나 막은 요청은 0.003%였습니다.",
    "한도가 작고 어느 구간에서든 정확히 지켜야 할 때. 슬라이딩 윈도 로그는 요청 시각을 모두 남겨 마지막 창 안의 요청만 셉니다. 키마다 한도만큼의 시각을 저장해야 합니다.",
  ],
  whenNotToUse: [
    "쉬던 클라이언트의 몰림을 일부러 받아 주고 싶을 때. 슬라이딩 윈도는 어느 창에서든 같은 한도를 적용합니다. 토큰 버킷은 버킷 크기만큼 한 번에 받습니다. Upstash Ratelimit은 maxTokens를 refillRate보다 크게 잡아 처음 몰림 한도를 높일 수 있다고 설명합니다.",
    "한도가 크고 키가 많은데 정확한 로그를 쓰려 할 때. 메모리가 요청 수에 비례해 늘어납니다. Figma의 계산으로 하루 500건 한도에 하루 사용자 10,000명이면 값 5,000,000개, 약 20MB입니다. Figma가 고른 1/60 크기 카운터로 바꾸면 약 2.4MB입니다.",
    "여러 서버가 공유 카운터를 읽은 뒤 따로 쓸 때. 읽기와 쓰기 사이에 다른 서버가 끼어들면 한도보다 많이 통과합니다. Figma는 Redis 토큰 버킷의 읽고 나서 쓰는 순서가 이런 경쟁 조건을 만든다고 설명합니다. Redis는 Lua 스크립트를 원자적으로 실행하므로 확인과 기록을 한 스크립트에 넣습니다.",
  ],
  cases: [
    {
      title: "Cloudflare: 숫자 두 개로 세는 슬라이딩 윈도 카운터",
      scenario:
        "직전 창의 수에 아직 겹치는 비율을 곱해 현재 창의 수에 더합니다. 고정 윈도 카운터는 주기적으로 초기화돼 몰림이 그대로 통과합니다. 요청 시각을 모두 남기는 방식은 더 정확하지만 처리량과 메모리 요구가 크다고 적습니다. 4억 건 분석에서 잘못 판단한 요청은 0.003%, 근사치와 실제 속도의 차이는 평균 6%였습니다.",
      sourceLabel:
        "Cloudflare Blog: How we built rate limiting capable of scaling to millions of domains",
      sourceUrl: "https://blog.cloudflare.com/counting-things-a-lot-of-different-things/",
    },
    {
      title: "Figma: 로그 대신 1/60 크기 카운터",
      scenario:
        "스팸 초대를 막으려고 사용자별 한도를 세 가지 방식으로 비교했습니다. Redis sorted set 로그는 메모리가 커서, 한도 창의 1/60 크기인 고정 창 카운터를 Redis hash에 두고 지난 창 치를 더하는 방식을 골랐습니다. 한도를 넘은 공격자에게는 429 대신 200을 돌려주고 초대 메일만 보내지 않았습니다.",
      sourceLabel: "Figma Blog: An alternative approach to rate limiting",
      sourceUrl: "https://www.figma.com/blog/an-alternative-approach-to-rate-limiting/",
    },
    {
      title: "Upstash Ratelimit: slidingWindow 알고리즘",
      scenario:
        'Redis 위의 TypeScript 라이브러리로 고정 윈도, 슬라이딩 윈도, 토큰 버킷을 제공합니다. slidingWindow(10, "10 s")는 직전 창 요청에 가중치를 곱해 현재 창 요청에 더합니다. 문서는 경계 문제를 풀지만 직전 창의 요청이 고르게 왔다고 가정하는 근사라고 적습니다.',
      sourceLabel: "Upstash Docs: Ratelimit algorithms",
      sourceUrl: "https://upstash.com/docs/redis/sdks/ratelimit-ts/algorithms",
    },
    {
      title: "Redis 문서: INCR로 만드는 고정 윈도",
      scenario:
        "IP와 현재 초를 이은 키를 INCR하고 EXPIRE를 걸어 IP마다 초당 10건을 넘으면 거절합니다. 카운터 하나를 쓰는 변형은 INCR 뒤 EXPIRE가 빠지는 경쟁 조건이 있어, 두 명령을 Lua 스크립트로 묶으라고 안내합니다.",
      sourceLabel: "Redis Docs: INCR, Pattern: rate limiter",
      sourceUrl: "https://redis.io/docs/latest/commands/incr/",
    },
  ],
  alternatives: [
    {
      name: "토큰 버킷",
      slug: "token-bucket",
      reason:
        "몰림을 버킷 크기만큼 허용해도 될 때. 일정 속도로 차는 토큰을 요청마다 하나씩 씁니다. Figma가 검토한 Redis 구현은 사용자마다 마지막 요청 시각과 남은 토큰 수, 값 두 개를 둡니다.",
    },
    {
      name: "리키 버킷",
      slug: "leaky-bucket",
      reason:
        "넘는 요청을 바로 거절하지 않고 늦춰서 받고 싶을 때. Nginx limit_req는 리키 버킷 방식으로, 한도를 넘는 요청을 burst 크기까지 지연시키고 그 이상은 오류로 끝냅니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "알고리즘보다 한도를 어디에, 누구 기준으로 걸지가 문제일 때. 키 설계, 로컬 한도와 전역 한도, 429 응답을 함께 다룹니다.",
    },
  ],
};
