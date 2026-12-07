import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/service-mesh/recordedRuns";
import {
  appFailures,
  atServer,
  outcomeOf,
  SCENES,
  serverFailures,
  sidecarStats,
  simulate,
} from "@/entities/pattern/catalog/service-mesh/simulation";
import { STORY } from "@/entities/pattern/catalog/service-mesh/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("service-mesh story", () => {
  it("quotes the model runs", () => {
    const [ch1, ch2, , ch4, ch5] = STORY.ko.chapters;
    const library = simulate(SCENES.library);
    expect(ch1?.body[1]).toContain(
      `호출 ${SCENES.library.calls}건이 back에 ${atServer(library)}번 갔고 그중 ${serverFailures(library)}번이 503`,
    );
    expect(appFailures(library)).toBe(0);
    const sidecar = simulate(SCENES.sidecar);
    expect(ch2?.body[1]).toContain(`같은 ${serverFailures(sidecar)}번의 503`);
    expect(appFailures(sidecar)).toBe(0);
    const stats = sidecarStats(simulate(SCENES.stats), atServer(simulate(SCENES.stats)));
    expect(ch4?.body[1]).toContain(`시도 ${stats.total}번, 재시도 ${stats.retry}번`);
    const amplify = simulate(SCENES.amplify);
    expect(ch5?.body[1]).toContain(`호출 1건이 back에 ${amplify.calls[0]?.atServer}번`);
  });

  it("quotes the recorded runs", () => {
    const [, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { flaky, stats, outage, slow, latency, memoryMiB, mtls } = RECORDED;
    expect(ch2?.body[1]).toContain(`${n(flaky.direct.calls)}건 중 ${flaky.direct.failed}건`);
    expect(ch2?.body[1]).toContain(`${flaky.meshRetries2.failed}건으로`);
    expect(ch2?.body[1]).toContain(`${n(flaky.meshRetries2.backReceived)}번`);
    expect(ch3?.body[1]).toContain(mtls.noCert);
    expect(ch3?.body[1]).toContain(mtls.backSawUri);
    expect(ch4?.body[1]).toContain(
      `upstream_rq_total ${n(stats.total)}, upstream_rq_retry ${stats.retry}, upstream_rq_retry_success ${stats.retrySuccess}`,
    );
    expect(ch5?.body[1]).toContain(
      `${outage.directApp2.backReceived}번, 사이드카만 재시도하면 ${outage.meshApp0.backReceived}번, 둘 다 재시도하면 ${outage.meshApp2.backReceived}번`,
    );
    expect(ch5?.body[1]).toContain(`${slow.meshMs}ms에 ${slow.meshStatus}`);
    expect(slow.backReceived).toBe(3);
    expect(ch6?.body[0]).toContain(`직접 호출 ${latency.direct.p50Ms}ms`);
    expect(ch6?.body[0]).toContain(`${latency.mesh.p50Ms}ms였고`);
    expect(ch6?.body[0]).toContain(`${latency.directAgain.p50Ms}ms와 ${latency.meshAgain.p50Ms}ms`);
    expect(ch6?.body[0]).toContain(`${memoryMiB.backProxy}MiB`);
    expect(ch6?.body[0]).toContain(`${memoryMiB.backApp}MiB`);
  });

  it("ends every model scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      if (chapter.scene !== "run")
        expect(outcomeOf(chapter.scene), chapter.scene).not.toBe("unexpected");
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
