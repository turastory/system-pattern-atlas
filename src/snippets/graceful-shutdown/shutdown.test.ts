import http from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { createDrain, shutdownBudget } from "@/snippets/graceful-shutdown/shutdown";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const agents: http.Agent[] = [];
afterEach(() => {
  for (const agent of agents.splice(0)) agent.destroy();
});

/** A server whose /work?ms= answers after that many milliseconds, wrapped in a drain. */
async function serve(options: { delayMs: number; timeoutMs: number }) {
  const drain = createDrain(options);
  const server = http.createServer(
    drain.handler((req, res) => {
      const url = new URL(req.url ?? "/", "http://x");
      if (url.pathname === "/readyz") {
        res.statusCode = drain.ready() ? 200 : 503;
        res.end();
        return;
      }
      setTimeout(() => res.end("ok"), Number(url.searchParams.get("ms") ?? 0));
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { drain, server, base: `http://127.0.0.1:${port}` };
}

function get(url: string, agent?: http.Agent) {
  return new Promise<{ status: number; connection: string | undefined; body: string }>(
    (resolve, reject) => {
      http
        .get(url, { agent }, (res) => {
          let body = "";
          res.on("data", (chunk: Buffer) => (body += chunk.toString()));
          res.on("end", () =>
            resolve({ status: res.statusCode ?? 0, connection: res.headers.connection, body }),
          );
        })
        .on("error", reject);
    },
  );
}

async function waitFor(check: () => boolean) {
  for (let i = 0; i < 200 && !check(); i += 1) await sleep(5);
  expect(check()).toBe(true);
}

describe("graceful shutdown", () => {
  it("finishes requests in progress, then refuses new connections", async () => {
    const { drain, server, base } = await serve({ delayMs: 0, timeoutMs: 2_000 });
    const pending = get(`${base}/work?ms=300`);
    await waitFor(() => drain.inFlight() === 1);
    const result = drain.shutdown(server);
    expect(await pending).toMatchObject({ status: 200, body: "ok" });
    expect(await result).toBe("drained");
    await expect(get(`${base}/readyz`)).rejects.toThrow(/ECONNREFUSED/);
  });

  it("fails readiness during the delay and tells keep-alive clients to close after it", async () => {
    const { drain, server, base } = await serve({ delayMs: 200, timeoutMs: 2_000 });
    const agent = new http.Agent({ keepAlive: true, maxSockets: 2 });
    agents.push(agent);
    expect((await get(`${base}/work?ms=1`, agent)).connection).toBe("keep-alive");
    const long = get(`${base}/work?ms=400`, agent);
    await waitFor(() => drain.inFlight() === 1);
    const result = drain.shutdown(server);
    const ready = await get(`${base}/readyz`, agent);
    expect(ready).toMatchObject({ status: 503, connection: "keep-alive" });
    expect(await long).toMatchObject({ status: 200, connection: "close" });
    expect(await result).toBe("drained");
  });

  it("cuts off requests that outlast the timeout", async () => {
    const { drain, server, base } = await serve({ delayMs: 0, timeoutMs: 100 });
    const pending = get(`${base}/work?ms=2000`);
    await waitFor(() => drain.inFlight() === 1);
    const began = Date.now();
    expect(await drain.shutdown(server)).toBe("cut");
    await expect(pending).rejects.toThrow(/socket hang up|ECONNRESET/);
    expect(Date.now() - began).toBeLessThan(1_000);
  });

  it("checks that preStop, delay and drain fit in the grace period", () => {
    expect(shutdownBudget({ preStopSeconds: 5, timeoutSeconds: 20 })).toEqual({
      neededSeconds: 25,
      spareSeconds: 5,
      fits: true,
    });
    expect(
      shutdownBudget({ preStopSeconds: 2, timeoutSeconds: 20, terminationGracePeriodSeconds: 4 }),
    ).toMatchObject({ fits: false, spareSeconds: -18 });
  });
});
