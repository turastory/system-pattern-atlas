/*
 * A member API in three layers: presentation (HTTP in and out), business (rules and use cases)
 * and data access (storage). Each layer calls only the layer under it, and `mayImport` states
 * that rule so a linter or a review can check it.
 */

export const LAYERS = ["presentation", "business", "data"] as const;
export type Layer = (typeof LAYERS)[number];

/** Closed: a layer imports only the layer right under it. Open: any layer under it. */
export type Layering = "closed" | "open";

export function mayImport(from: Layer, to: Layer, layering: Layering): boolean {
  const a = LAYERS.indexOf(from);
  const b = LAYERS.indexOf(to);
  if (b <= a) return b === a;
  return layering === "open" || b === a + 1;
}

/* ---------- Data access ---------- */

export interface Member {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly points: number;
}

export class MemberRepository {
  private readonly rows = new Map<number, Member>();
  private next = 1;

  find(id: number): Member | undefined {
    return this.rows.get(id);
  }

  insert(name: string, email: string): number {
    const id = this.next++;
    this.rows.set(id, { id, name, email, points: 0 });
    return id;
  }

  update(member: Member): void {
    this.rows.set(member.id, member);
  }
}

/* ---------- Business ---------- */

export type Grade = "gold" | "silver" | "bronze";

/** The one copy of the grading rule; every entry point asks the business layer for it. */
export function gradeOf(points: number, goldAt = 1000): Grade {
  return points >= goldAt ? "gold" : points >= 300 ? "silver" : "bronze";
}

export class MemberService {
  private readonly members: MemberRepository;

  constructor(members: MemberRepository) {
    this.members = members;
  }

  getMember(id: number): (Member & { readonly grade: Grade }) | undefined {
    const member = this.members.find(id);
    return member && { ...member, grade: gradeOf(member.points) };
  }

  createMember(name: string, email: string): number | null {
    if (name.trim() === "" || !email.includes("@")) return null;
    return this.members.insert(name.trim(), email);
  }

  addPoints(id: number, points: number): boolean {
    const member = this.members.find(id);
    if (!member || !Number.isInteger(points) || points <= 0) return false;
    this.members.update({ ...member, points: member.points + points });
    return true;
  }
}

/* ---------- Presentation ---------- */

export interface Reply {
  readonly status: number;
  readonly body: unknown;
}

export class MemberController {
  private readonly service: MemberService;

  constructor(service: MemberService) {
    this.service = service;
  }

  handle(method: string, path: string, body: Record<string, unknown> = {}): Reply {
    const id = Number(path.split("/")[2]);
    if (method === "GET") {
      const member = this.service.getMember(id);
      return member ? { status: 200, body: member } : { status: 404, body: { error: "not_found" } };
    }
    if (method === "POST") {
      const id = this.service.createMember(String(body.name ?? ""), String(body.email ?? ""));
      return id === null
        ? { status: 400, body: { error: "invalid" } }
        : { status: 201, body: { id } };
    }
    if (method === "PATCH" && path.endsWith("/points"))
      return this.service.addPoints(id, Number(body.points))
        ? { status: 204, body: null }
        : { status: 400, body: { error: "invalid" } };
    return { status: 405, body: null };
  }
}

/** Builds the layers bottom to top. */
export function buildMembers(): MemberController {
  return new MemberController(new MemberService(new MemberRepository()));
}
