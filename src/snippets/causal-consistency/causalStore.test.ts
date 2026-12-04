import { describe, expect, it } from "vitest";

import { isLater, Replica, Session } from "@/snippets/causal-consistency/causalStore";

const options = { checkDependencies: true, conflict: "last-writer-wins" } as const;

describe("causal store", () => {
  it("gives a write the dependencies its session read or wrote", () => {
    const [r1, r2] = [new Replica("r1", options), new Replica("r2", options)];
    const alice = new Session();
    const bob = new Session();
    const post = r1.write(alice, "q", "post", "lost my ring");
    expect(post.deps).toEqual([]);
    r2.receive(post);
    expect(r2.read(bob, "post")?.id).toBe("q");
    expect(r2.write(bob, "r", "reply", "found it?").deps).toEqual(["q"]);
  });

  it("holds a reply back until the post it depends on arrives", () => {
    const [r1, r2, r3] = ["r1", "r2", "r3"].map((name) => new Replica(name, options));
    const alice = new Session();
    const bob = new Session();
    const carol = new Session();
    const post = r1!.write(alice, "q", "post", "lost my ring");
    r2!.receive(post);
    r2!.read(bob, "post");
    const reply = r2!.write(bob, "r", "reply", "found it?");

    expect(r3!.receive(reply)).toEqual([]);
    expect(r3!.waiting.map((write) => write.id)).toEqual(["r"]);
    expect(r3!.read(carol, "reply")).toBeUndefined();
    expect(r3!.receive(post)).toEqual(["q", "r"]);
    expect(r3!.read(carol, "reply")?.id).toBe("r");
  });

  it("shows the reply without the post when dependencies are not checked", () => {
    const r3 = new Replica("r3", { checkDependencies: false, conflict: "last-writer-wins" });
    const reply = {
      id: "r",
      key: "reply",
      value: "found it?",
      stamp: { counter: 2, replica: "r2" },
      deps: ["q"],
    };
    expect(r3.receive(reply)).toEqual(["r"]);
    const carol = new Session();
    expect(r3.read(carol, "reply")?.id).toBe("r");
    expect(r3.read(carol, "post")).toBeUndefined();
  });

  it("lets concurrent writes diverge in arrival order, and converge with last writer wins", () => {
    for (const [conflict, expected] of [
      ["arrival-order", ["b", "a"]],
      ["last-writer-wins", ["b", "b"]],
    ] as const) {
      const r1 = new Replica("r1", { checkDependencies: true, conflict });
      const r2 = new Replica("r2", { checkDependencies: true, conflict });
      const a = r1.write(new Session(), "a", "title", "a");
      const b = r2.write(new Session(), "b", "title", "b");
      r1.receive(b);
      r2.receive(a);
      const reads = [r1, r2].map((replica) => replica.read(new Session(), "title")?.value);
      expect(reads, conflict).toEqual(expected);
    }
  });

  it("orders Lamport stamps by counter, then by replica name", () => {
    expect(isLater({ counter: 2, replica: "r1" }, { counter: 1, replica: "r2" })).toBe(true);
    expect(isLater({ counter: 1, replica: "r2" }, { counter: 1, replica: "r1" })).toBe(true);
    expect(isLater({ counter: 1, replica: "r1" }, { counter: 1, replica: "r2" })).toBe(false);
  });

  it("advances the Lamport clock past every write it applied", () => {
    const r1 = new Replica("r1", options);
    r1.receive({ id: "x", key: "k", value: "x", stamp: { counter: 7, replica: "r9" }, deps: [] });
    expect(r1.write(new Session(), "y", "k", "y").stamp).toEqual({ counter: 8, replica: "r1" });
  });
});
