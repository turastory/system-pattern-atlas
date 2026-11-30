import { Navigate, useLocation, useParams } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import {
  catalogCategoryHref,
  catalogSectionFor,
  ROADMAP_PATTERN_TOPICS,
} from "@/entities/pattern/catalog/roadmap";
import { groupName, localizePattern, topicName } from "@/entities/pattern/i18n/catalogText";
import { getCategory } from "@/entities/pattern/model/category";
import { patternHeadword, patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { NotFoundView } from "@/shared/ui/feedback/NotFoundView";
import { CatalogBreadcrumb } from "@/entities/pattern/ui/CatalogBreadcrumb";
import { PatternDetail } from "@/widgets/pattern-detail/ui/PatternDetail";

export function PatternDetailPage() {
  const { slug = "" } = useParams();
  const locale = useLocale();
  const entry = findPatternBySlug(slug);
  const { pathname, search, hash } = useLocation();
  if (!entry) return <NotFoundView />;
  const pattern = localizePattern(entry, locale);
  // A concept opened under /patterns (or the reverse) moves to its one canonical address.
  const canonical = patternPath(pattern);
  if (pathname !== canonical)
    return <Navigate to={{ pathname: canonical, search, hash }} replace />;
  const topic = ROADMAP_PATTERN_TOPICS.find(({ id }) => id === pattern.category);

  const section = topic && catalogSectionFor(topic);

  return (
    <div className="pb-24">
      <title>
        {locale === "en"
          ? `${pattern.name} | System Pattern Atlas`
          : `${pattern.name} (${pattern.nameKo}) | System Pattern Atlas`}
      </title>
      <PatternDetail
        key={pattern.slug}
        pattern={pattern}
        breadcrumb={
          <CatalogBreadcrumb
            parents={[
              ...(section
                ? [{ label: groupName(section.id, locale), to: catalogCategoryHref(section.id) }]
                : []),
              {
                label: topic ? topicName(topic, locale) : getCategory(pattern.category).labelKo,
                to: catalogCategoryHref(pattern.category),
              },
            ]}
            current={patternHeadword(pattern, locale)}
          />
        }
      />
    </div>
  );
}
