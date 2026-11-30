import { describe, expect, it } from "vitest";

import { splitLead } from "@/widgets/pattern-detail/lib/splitLead";

describe("splitLead", () => {
  it.each([
    [
      "열린 동안에는 성공했을 요청도 거절합니다. 대체 응답이 없으면 사용자가 오류를 봅니다.",
      "열린 동안에는 성공했을 요청도 거절합니다.",
      "대체 응답이 없으면 사용자가 오류를 봅니다.",
    ],
    [
      "메모리 안 자료 구조 같은 로컬 자원. 오버헤드만 늘어납니다",
      "메모리 안 자료 구조 같은 로컬 자원.",
      "오버헤드만 늘어납니다",
    ],
    [
      "Rejects calls while open. Users see errors.",
      "Rejects calls while open.",
      "Users see errors.",
    ],
    ["Is it open? Then fail fast.", "Is it open?", "Then fail fast."],
    ['It says "stop." Then it waits.', 'It says "stop."', "Then it waits."],
    [
      "교착 상태와 재시도로 막습니다. autocommit이 꺼져 있으면 다릅니다.",
      "교착 상태와 재시도로 막습니다.",
      "autocommit이 꺼져 있으면 다릅니다.",
    ],
  ])("splits %s at the first sentence end", (text, lead, rest) => {
    expect(splitLead(text)).toEqual({ lead, rest });
  });

  it.each([
    "Count only target failures, e.g. timeouts and 5xx responses",
    "Upgrade to MySQL 8.0. 이후 버전은 기본값이 다릅니다",
    "곱하는 값은 0.8에서 1.2 사이입니다",
    "Shows p50, p99 and p99.9 of response times",
    "근거 행이 이미 있으면 SELECT ... FOR UPDATE로 잠급니다",
    "Lock with SELECT … FOR UPDATE first",
    "캐시 값, 기본값, 축소된 기능으로 대신 응답할 수 있을 때",
  ])("keeps %s as one lead", (text) => {
    expect(splitLead(text)).toEqual({ lead: text, rest: "" });
  });

  it("trims surrounding whitespace", () => {
    expect(splitLead("  One.   Two.  ")).toEqual({ lead: "One.", rest: "Two." });
  });
});
