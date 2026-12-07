import { describe, expect, it } from "vitest";

import { requestsRun, responseTimes } from "@/entities/pattern/catalog/tcp-handshake/simulation";
import { STORY } from "@/entities/pattern/catalog/tcp-handshake/story";
import { BURST_3S, BURST_9S, TCP_RUN } from "@/entities/pattern/catalog/tcp-handshake/verifiedRun";
import { SYN_ROWS } from "@/entities/pattern/catalog/tcp-handshake/TcpHandshakeScene";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

/** How many connections of a burst finished connect() near `seconds` (within 0.25 s). */
const near = (burst: typeof BURST_3S, seconds: number) =>
  burst.filter(([, connectMs]) => Math.abs(connectMs / 1000 - seconds) < 0.25).length;

describe("tcp handshake story", () => {
  it("quotes the reuse comparison as the model runs it", () => {
    expect(responseTimes(requestsRun(50, 3, false)).at(-1)).toBe(300);
    expect(responseTimes(requestsRun(50, 3, true)).at(-1)).toBe(200);
  });

  it("quotes the 3 s pause as recorded: 10 quick, then 1, 21 and 8 near 1.1, 2.1 and 3.1 s", () => {
    expect(BURST_3S.filter(([, connectMs]) => connectMs < 60)).toHaveLength(10);
    expect(BURST_3S.filter(([, c, firstByte]) => c < 60 && firstByte > 2000)).toHaveLength(9);
    expect([near(BURST_3S, 1.1), near(BURST_3S, 2.1), near(BURST_3S, 3.1)]).toEqual([1, 21, 8]);
    expect(TCP_RUN.burst3s.listenOverflows).toBe(67);
  });

  it("quotes the 9 s pause as recorded: 12 near 7.2 s and 8 near 11.3 s", () => {
    expect([near(BURST_9S, 7.2), near(BURST_9S, 11.3)]).toEqual([12, 8]);
  });

  it("draws one queued and two retrying connections in the SYN chapter", () => {
    const [queued, ...retried] = SYN_ROWS.map((index) => BURST_9S[index]!);
    expect(queued![1]).toBeLessThan(60);
    for (const row of retried) expect(row[1]).toBeGreaterThan(7000);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
