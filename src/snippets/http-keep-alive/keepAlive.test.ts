import http from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { clientIdleTimeoutMs, get, keepAliveAgent } from "@/snippets/http-keep-alive/keepAlive";

const servers: http.Server[] = [];
const agents: http.Agent[] = [];

/** A server that counts the TCP connections it accepts. */
async function serve(keepAliveTimeout: number) {
  let connections = 0;
  const server = http.createServer((_, res) => res.end("ok"));
  server.keepAliveTimeout = keepAliveTimeout;
  server.on("connection", () => (connections += 1));
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/`, connections: () => connections };
}

const agent = (options: Parameters<typeof keepAliveAgent>[0]) => {
  const created = keepAliveAgent(options);
  agents.push(created);
  return created;
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(async () => {
  for (const item of agents.splice(0)) item.destroy();
  await Promise.all(
    servers.splice(0).map((server) => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    }),
  );
});

describe("http keep-alive agent", () => {
  it("drops idle connections earlier than the server", () => {
    expect(clientIdleTimeoutMs(75_000)).toBe(74_000);
    expect(clientIdleTimeoutMs(60_000, 5_000)).toBe(55_000);
    expect(clientIdleTimeoutMs(1_000)).toBe(500);
  });

  it("sends requests one after another over one connection", async () => {
    const server = await serve(10_000);
    const client = agent({ concurrency: 4, serverIdleMs: 10_000 });
    for (let i = 0; i < 10; i += 1) expect(await get(server.url, client)).toBe("ok");
    expect(server.connections()).toBe(1);
  });

  it("opens a connection per request without keep-alive", async () => {
    const server = await serve(10_000);
    const plain = new http.Agent({ keepAlive: false });
    agents.push(plain);
    for (let i = 0; i < 5; i += 1) await get(server.url, plain);
    expect(server.connections()).toBe(5);
  });

  it("closes a socket that stayed idle past its timeout and dials again", async () => {
    const server = await serve(10_000);
    // The server's 10 s would allow reuse; the client's 200 ms idle timeout ends it first.
    const client = agent({ concurrency: 1, serverIdleMs: 400 });
    await get(server.url, client);
    await sleep(350);
    await get(server.url, client);
    expect(server.connections()).toBe(2);
  });
});
