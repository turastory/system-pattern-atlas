import { KEYWORDS, type KeywordDef } from "@/entities/pattern/catalog/generated/taxonomy";
import {
  RELATIONS,
  type RelationDef,
  type RelationKind,
} from "@/entities/pattern/catalog/generated/relations";

/**
 * How a relation reads from one page. Directed relations read differently from each end:
 * a pattern "prevents" a failure, and the failure is "prevented by" the pattern.
 */
export type RelationRole =
  | "prevents"
  | "preventedBy"
  | "causes"
  | "causedBy"
  | "uses"
  | "usedBy"
  | "alternative"
  | "compare"
  | "complement";

/** Display order on the detail page: failure links first, since they are the point of the site. */
export const RELATION_ROLES: readonly RelationRole[] = [
  "prevents",
  "preventedBy",
  "causes",
  "causedBy",
  "uses",
  "usedBy",
  "alternative",
  "compare",
  "complement",
];

const FORWARD: Record<RelationKind, RelationRole> = {
  prevents: "prevents",
  causes: "causes",
  uses: "uses",
  alternative: "alternative",
  compare: "compare",
  complement: "complement",
};

const BACKWARD: Record<RelationKind, RelationRole> = {
  prevents: "preventedBy",
  causes: "causedBy",
  uses: "usedBy",
  alternative: "alternative",
  compare: "compare",
  complement: "complement",
};

export interface RelatedKeyword {
  readonly role: RelationRole;
  readonly keyword: KeywordDef;
  /** The relation as stored, for looking up its text in other languages. */
  readonly relation: RelationDef;
  /** Korean one-line reason from research/mapping.tsv. */
  readonly reason: string;
}

const keywordsBySlug = new Map(KEYWORDS.map((keyword) => [keyword.slug, keyword]));

export function findKeyword(slug: string): KeywordDef | undefined {
  return keywordsBySlug.get(slug);
}

/** Every keyword linked to `slug`, read from its side, in RELATION_ROLES order. */
export function relatedKeywords(slug: string): readonly RelatedKeyword[] {
  const related: RelatedKeyword[] = [];
  for (const relation of RELATIONS) {
    const other =
      relation.from === slug ? relation.to : relation.to === slug ? relation.from : undefined;
    const keyword = other ? keywordsBySlug.get(other) : undefined;
    if (!keyword) continue;
    const role = relation.from === slug ? FORWARD[relation.relation] : BACKWARD[relation.relation];
    related.push({ role, keyword, relation, reason: relation.reason });
  }
  return related.toSorted(
    (left, right) => RELATION_ROLES.indexOf(left.role) - RELATION_ROLES.indexOf(right.role),
  );
}
