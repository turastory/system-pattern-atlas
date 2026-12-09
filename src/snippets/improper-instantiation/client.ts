/**
 * Builds the HTTP agent once and shares it, instead of building a new Agent for every request. An
 * Agent keeps the socket pool, so a new one per request opens a new TCP connection per request and,
 * with keepAlive, leaves the old socket open until something closes it. Same idea as client.go in
 * this folder.
 *
 * Node.js http.Agent: https://nodejs.org/api/http.html#class-httpagent
 * Azure Architecture Center, Improper Instantiation antipattern:
 * https://learn.microsoft.com/en-us/azure/architecture/antipatterns/improper-instantiation/
 */
import { Agent, get as httpGet } from "node:http";

/** The one agent a process shares. Create it at startup and pass it to the code that calls out. */
export function createAgent(): Agent {
  return new Agent({ keepAlive: true, maxSockets: 32, maxFreeSockets: 32, timeout: 60_000 });
}

/** GET `url` with `agent` and return the body. */
export function get(url: string, agent: Agent): Promise<string> {
  return new Promise((resolve, reject) => {
    httpGet(url, { agent }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (body += chunk));
      res.on("end", () =>
        res.statusCode === 200
          ? resolve(body)
          : reject(new Error(`GET ${url}: ${res.statusCode ?? "no status"}`)),
      );
    }).on("error", reject);
  });
}

/**
 * The antipattern: a new agent, so a new socket pool, per call. Returns the agent so a caller (or
 * a test) can see the socket it left open.
 */
export async function getWithNewAgent(url: string): Promise<{ body: string; agent: Agent }> {
  const agent = new Agent({ keepAlive: true });
  return { body: await get(url, agent), agent };
}

/** Calls a service with an agent it was given. */
export class Fetcher {
  constructor(private readonly agent: Agent) {}

  get(url: string): Promise<string> {
    return get(url, this.agent);
  }
}
