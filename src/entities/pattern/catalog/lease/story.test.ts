import { describe, expect, it } from "vitest";

import {
  EXPIRY_RUN,
  INTERVAL_RUNS,
  keepalives,
  nodeLeaseSeconds,
  nodeRenewals,
  recorded,
  SCENES,
} from "@/entities/pattern/catalog/lease/simulation";
import { STORY } from "@/entities/pattern/catalog/lease/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const seconds = (ms: number) => (ms / 1000).toFixed(1);
const expiredAfter = (ttl: number) =>
  [1, 2, 3].map((k) => Number(recorded(`expiry/ttl${ttl}/${k}`, "expired_after_ms").value));

describe("lease story", () => {
  it("plays every chapter's recorded run", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "expiry",
      "interval",
      "recv",
      "send",
      "node",
    ]);
    for (const chapter of STORY.ko.chapters) expect(SCENES[chapter.scene]).toBeDefined();
  });

  it("quotes the expiry and minimum TTL runs", () => {
    expect(recorded(EXPIRY_RUN, "granted").value).toBe("TTL 5");
    for (const after of expiredAfter(5)) expect(seconds(after)).toBe("5.4");
    expect(text(0)).toContain("마지막 갱신 응답 뒤 5.4초에");
    const ttl2 = expiredAfter(2);
    expect(text(0)).toContain(
      `TTL 2초에서는 ${seconds(Math.min(...ttl2))}초에서 ${seconds(Math.max(...ttl2))}초`,
    );
    expect(recorded("min-ttl", "granted_ttl", { value: "2" }).note).toBe("requested 1 s");
    expect(text(0)).toContain("1초를 요청한 리스는 2초로");
  });

  it("quotes the renewal interval runs", () => {
    const [short, long] = INTERVAL_RUNS;
    const stall = recorded(long, "event", { value: "stall" }).tMs;
    const resume = recorded(long, "event", { value: "resume" }).tMs;
    expect(text(1)).toContain(`${seconds(stall)}초부터 ${seconds(resume - stall)}초 동안`);
    const beforeStall = keepalives(short).filter((op) => op.to < stall);
    expect(text(1)).toContain(`${seconds(beforeStall.at(-1)!.to)}초에 갱신이 닿아`);
    const lost = keepalives(long).find((op) => !op.ok)!;
    expect(text(1)).toContain(`${seconds(lost.from)}초에 보낸 갱신은 ${seconds(lost.to)}초에`);
  });

  it("quotes the step-down runs", () => {
    const recv = "stepdown/recv";
    expect(text(2)).toContain(`${seconds(recorded(recv, "key_deleted").tMs)}초에 리스를 거둬`);
    expect(text(2)).toContain(`${seconds(recorded(recv, "last_reply").tMs)}초부터 TTL을 센`);
    expect(text(2)).toContain(`${seconds(recorded(recv, "stopped", { node: "A" }).tMs)}초에야`);
    expect(text(2)).toContain(`${seconds(Number(recorded(recv, "overlap_ms").value))}초 동안 함께`);
    const send = "stepdown/send";
    expect(text(3)).toContain(
      `A는 ${seconds(recorded(send, "stopped", { node: "A" }).tMs)}초에 멈췄고`,
    );
    expect(text(3)).toContain(`${seconds(recorded(send, "key_deleted").tMs)}초에 리스를 거뒀`);
    expect(text(3)).toContain(
      `${seconds(Number(recorded(send, "a_stop_before_expiry_ms").value))}초 먼저 물러났습니다`,
    );
  });

  it("quotes the node Lease run", () => {
    expect(nodeRenewals().length).toBeGreaterThanOrEqual(4);
    expect(text(4)).toContain(`leaseDurationSeconds는 ${nodeLeaseSeconds()}이었습니다`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords).toHaveLength(STORY.ko.keywords.length);
  });
});
