import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/deadlock/copy";
import { captionAt, endText } from "@/entities/pattern/catalog/deadlock/DeadlockScene";
import { outcomeOf, runFor, victimOf } from "@/entities/pattern/catalog/deadlock/simulation";
import { balancesAt, closingStep } from "@/entities/pattern/catalog/deadlock/stage";
import { STORY } from "@/entities/pattern/catalog/deadlock/story";
import { VERIFIED } from "@/entities/pattern/catalog/deadlock/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

/** The MySQL lock-order check from verify-snippets.log that the last chapter quotes. */
const ORDER_CHECK = { transfers: 200, retries: { "call-order": 184, "id-order": 0 } } as const;

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runFor(VERIFIED, chapter.scene);
};

describe("deadlock story", () => {
  it("ends each recorded run the way its chapter says", () => {
    expect(STORY.ko.chapters.map((_, index) => outcomeOf(runOf(index)))).toEqual([
      "retried",
      "retried",
      "retried",
      "timeout",
      "queued",
    ]);
  });

  it("rolls back the side each chapter names, with the code and time it names", () => {
    expect(victimOf(runOf(0))).toMatchObject({ session: "T2", code: "1213", closer: "T2" });
    expect(runOf(0).steps[5]?.elapsedMs).toBe(8);
    expect(victimOf(runOf(1))).toMatchObject({ session: "T1", code: "1213", closer: "T2" });
    expect(runOf(1).steps[3]?.affected).toBe(4);
    expect(victimOf(runOf(2))).toMatchObject({ session: "T2", code: "40P01", elapsedMs: 1002 });
    expect(runOf(2).steps.map((step) => step.sqlstate)).toContain("25P02");
  });

  it("leaves the total at 480 with detection off and 500 in the same order", () => {
    expect(balancesAt(runOf(3), runOf(3).steps.length).total).toBe(480);
    expect(runOf(3).steps.filter((step) => step.errorCode === "1205")).toHaveLength(2);
    expect(closingStep(runOf(4))).toBeNull();
    expect(balancesAt(runOf(4), runOf(4).steps.length).total).toBe(500);
    expect(runOf(4).steps[3]?.elapsedMs).toBe(7516);
  });

  it("names the step just issued and the end of the run", () => {
    expect(captionAt(runOf(0), { cursor: 6, cycle: true }, COPY.en)).toBe(COPY.en.sub.cycle);
    expect(captionAt(runOf(0), { cursor: 6, cycle: false }, COPY.en)).toBe(
      "T2 UPDATE id=1 ERROR 1213",
    );
    expect(captionAt(runOf(4), { cursor: 4, cycle: false }, COPY.en)).toBe("T2 UPDATE id=1 wait");
    expect(endText(runOf(3), COPY.en)).toBe("1205 on both statements, total 480");
    expect(endText(runOf(1), COPY.ko)).toBe("교착 오류 뒤 재시도: T1 ERROR 1213");
  });

  it("quotes the lock-order check from the snippet log", () => {
    const log = readFileSync(
      resolve(process.cwd(), "../research/verify/deadlock/verify-snippets.log"),
      "utf8",
    );
    expect(log).toContain(
      `check=typescript-retry-unordered transfers=${ORDER_CHECK.transfers} deadlock_retries=${ORDER_CHECK.retries["call-order"]} `,
    );
    expect(log).toContain(`check=typescript-transfer-ordered transfers=${ORDER_CHECK.transfers} `);
    const claims = readFileSync(resolve(process.cwd(), "../research/claims/deadlock.tsv"), "utf8");
    expect(claims).toContain("lock_deadlocks delta 0");
    expect(VERIFIED.versions.mysql?.version).toBe("8.4.13");
    const last = (story: typeof STORY.ko) => story.chapters.at(-1)?.body.join(" ") ?? "";
    expect(last(STORY.ko)).toContain(`이체 ${ORDER_CHECK.transfers}건은 재시도 없이`);
    expect(last(STORY.ko)).toContain(`재시도가 ${ORDER_CHECK.retries["call-order"]}번`);
    expect(last(STORY.en)).toContain(
      `${ORDER_CHECK.transfers} transfers locking by id finished without a retry`,
    );
    expect(last(STORY.en)).toContain(`needed ${ORDER_CHECK.retries["call-order"]} retries`);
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
