import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { AUTOMERGE_RUN, RIAK_RUN } from "@/entities/pattern/catalog/crdt/verifiedRun";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
function read(file: string) {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), `evidence/verify/crdt/${file}`),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("crdt recorded runs match the evidence files", () => {
  it("copies every Automerge step exactly", () => {
    const rows = read("results.tsv");
    expect(rows[0]).toMatchObject({
      date: AUTOMERGE_RUN.date,
      library: AUTOMERGE_RUN.library,
      version: AUTOMERGE_RUN.version,
    });
    for (const step of AUTOMERGE_RUN.steps)
      expect(
        rows.find((row) => row.step === step.step),
        step.step,
      ).toMatchObject({
        replica: step.replica,
        cart: step.cart,
        likes: step.likes,
        plain_likes: step.plainLikes,
        title: step.title,
      });
    expect(rows.find((row) => row.replica === "AB")?.note).toBe(AUTOMERGE_RUN.conflicts);
    expect(rows.find((row) => row.replica === "BA")?.note).toBe(AUTOMERGE_RUN.conflicts);
    expect(rows.find((row) => row.replica === "AB=BA")?.note).toBe(AUTOMERGE_RUN.sameOrder);
    expect(rows.find((row) => row.replica === "AB+B")?.note).toBe(AUTOMERGE_RUN.repeat);
  });

  it("copies the Riak steps exactly", () => {
    const rows = read("riak-results.tsv");
    expect(rows[0]).toMatchObject({
      date: RIAK_RUN.date,
      image: RIAK_RUN.image,
      server_version: RIAK_RUN.version,
    });
    for (const step of RIAK_RUN.steps)
      expect(
        rows.find((row) => row.step === step.step),
        step.step,
      ).toMatchObject({
        case: step.case,
        actor: step.actor,
        status: step.status,
        value: step.value,
      });
  });

  it("removed milk with a context read before Bob's add in both Riak cases", () => {
    const rows = read("riak-results.tsv");
    for (const name of ["other-item", "same-item"]) {
      const actors = rows.filter((row) => row.case === name).map((row) => row.actor);
      expect(actors).toEqual(["setup", "Alice", "Bob", "Alice", "Carol"]);
    }
  });
});
