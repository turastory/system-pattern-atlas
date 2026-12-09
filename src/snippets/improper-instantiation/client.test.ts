import { createServer, type Agent, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAgent, Fetcher, getWithNewAgent } from "@/snippets/improper-instantiation/client";

let server: Server;
let url: string;
let accepted = 0;
const agents: Agent[] = [];

beforeEach(async () => {
  accepted = 0;
  server = createServer((_req, res) => res.end("ok"));
  server.on("connection", () => accepted++);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

afterEach(async () => {
  for (const agent of agents.splice(0)) agent.destroy();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

describe("improper instantiation", () => {
  it("opens a connection per request with a new agent per request", async () => {
    for (let i = 0; i < 20; i++) {
      const { body, agent } = await getWithNewAgent(url);
      agents.push(agent);
      expect(body).toBe("ok");
    }
    expect(accepted).toBe(20);
    // Each agent keeps its idle socket open.
    expect(agents.reduce((n, agent) => n + Object.values(agent.freeSockets).flat().length, 0)).toBe(
      20,
    );
  });

  it("reuses one connection with a shared agent", async () => {
    const agent = createAgent();
    agents.push(agent);
    const fetcher = new Fetcher(agent);
    for (let i = 0; i < 20; i++) expect(await fetcher.get(url)).toBe("ok");
    expect(accepted).toBe(1);
  });

  it("rejects a non-200 response", async () => {
    server.removeAllListeners("request");
    server.on("request", (_req, res) => {
      res.statusCode = 404;
      res.end();
    });
    const agent = createAgent();
    agents.push(agent);
    await expect(new Fetcher(agent).get(url)).rejects.toThrow("404");
  });
});
