import { describe, expect, it } from "vitest";

import {
  cloudFamily,
  Endpoint,
  localFamily,
  Uploads,
  uploadsFrom,
} from "@/snippets/abstract-factory/infra";

describe("abstract factory", () => {
  it("shares uploads across hosts when both products come from the cloud family", () => {
    const endpoint = new Endpoint();
    const hostA = uploadsFrom(cloudFamily(endpoint));
    const hostB = uploadsFrom(cloudFamily(endpoint));
    hostA.upload("upload-00", "image");
    hostA.upload("upload-01", "image");
    expect(hostA.work()).toBe("image");
    expect(hostB.work()).toBe("image");
  });

  it("works on one host with the local family", () => {
    const host = uploadsFrom(localFamily());
    host.upload("upload-00", "image");
    expect(host.work()).toBe("image");
    expect(host.work()).toBeUndefined();
  });

  it("rejects a blob store and a queue from different families at compile time", () => {
    const endpoint = new Endpoint();
    // A local blob store with the shared queue: host b gets a job whose file is on host a.
    const hostA = new Uploads(
      localFamily().blobStore(),
      // @ts-expect-error Queue<"cloud"> is not assignable to Queue<"local">.
      cloudFamily(endpoint).queue(),
    );
    const hostB = new Uploads(
      localFamily().blobStore(),
      // @ts-expect-error Queue<"cloud"> is not assignable to Queue<"local">.
      cloudFamily(endpoint).queue(),
    );
    hostA.upload("upload-00", "image");
    hostA.upload("upload-01", "image");
    expect(hostA.work()).toBe("image");
    expect(() => hostB.work()).toThrow("local: upload-01 not found");
  });
});
