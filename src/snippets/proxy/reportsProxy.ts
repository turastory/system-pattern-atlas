/*
 * Stand-ins for a Reports store. Each proxy implements the same Reports interface as the real
 * store and decides when and whether a call reaches it: LazyReports builds it on first use,
 * CachingReports answers repeated reads from memory, GuardedReports checks the caller's role.
 * withCallLog does the same forwarding with the language's own Proxy object.
 */

export interface User {
  readonly name: string;
  readonly role: "viewer" | "ops" | "admin";
}

export interface Reports {
  get(user: User, id: number): Promise<string>;
  delete(user: User, id: number): Promise<void>;
  /** Removes every report from before the given day; resolves to how many were removed. */
  purge(user: User, beforeDay: number): Promise<number>;
}

/** Virtual proxy: builds the real store on the first call, once. */
export class LazyReports implements Reports {
  private real: Reports | undefined;

  constructor(private readonly build: () => Reports) {}

  private subject(): Reports {
    this.real ??= this.build();
    return this.real;
  }

  get(user: User, id: number) {
    return this.subject().get(user, id);
  }

  delete(user: User, id: number) {
    return this.subject().delete(user, id);
  }

  purge(user: User, beforeDay: number) {
    return this.subject().purge(user, beforeDay);
  }
}

/** Caching proxy: keeps up to `capacity` rendered reports, least recently used out first. */
export class CachingReports implements Reports {
  /** Map keeps insertion order: the first key is the least recently used. */
  private readonly entries = new Map<number, string>();
  hits = 0;
  misses = 0;

  constructor(
    private readonly next: Reports,
    private readonly capacity: number,
  ) {}

  async get(user: User, id: number): Promise<string> {
    const cached = this.entries.get(id);
    if (cached !== undefined) {
      this.hits += 1;
      this.entries.delete(id);
      this.entries.set(id, cached);
      return cached;
    }
    this.misses += 1;
    const body = await this.next.get(user, id);
    if (this.capacity > 0) {
      this.entries.set(id, body);
      if (this.entries.size > this.capacity) {
        const oldest = this.entries.keys().next().value;
        if (oldest !== undefined) this.entries.delete(oldest);
      }
    }
    return body;
  }

  async delete(user: User, id: number): Promise<void> {
    await this.next.delete(user, id);
    this.entries.delete(id);
  }

  /** The store doesn't say which ids it removed, so the whole cache goes. */
  async purge(user: User, beforeDay: number): Promise<number> {
    const removed = await this.next.purge(user, beforeDay);
    this.entries.clear();
    return removed;
  }
}

export class ForbiddenError extends Error {}

/**
 * Protection proxy: delete needs admin, purge admin or ops; every call it lets through goes to
 * the audit log. It sees only calls made on it, not calls the real store makes on itself.
 */
export class GuardedReports implements Reports {
  constructor(
    private readonly next: Reports,
    private readonly audit: (line: string) => void,
  ) {}

  get(user: User, id: number) {
    return this.next.get(user, id);
  }

  async delete(user: User, id: number): Promise<void> {
    if (user.role !== "admin") throw new ForbiddenError(`delete ${id} by ${user.name}`);
    this.audit(`delete id=${id} by=${user.name}`);
    await this.next.delete(user, id);
  }

  async purge(user: User, beforeDay: number): Promise<number> {
    if (user.role === "viewer") throw new ForbiddenError(`purge by ${user.name}`);
    this.audit(`purge before=${beforeDay} by=${user.name}`);
    return this.next.purge(user, beforeDay);
  }
}

/**
 * The same forwarding with JavaScript's Proxy object: a get trap wraps every method of the
 * target so each call is reported before it is forwarded. The proxy is a different object from
 * the target, and methods run with the target as `this`.
 */
export function withCallLog<T extends object>(target: T, onCall: (method: string) => void): T {
  return new Proxy(target, {
    get(obj, property, receiver) {
      const value: unknown = Reflect.get(obj, property, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        onCall(String(property));
        return Reflect.apply(value, obj, args);
      };
    },
  });
}
