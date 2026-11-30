import { CATALOG_TABS } from "@/entities/pattern/catalog/roadmap";
import { groupName } from "@/entities/pattern/i18n/catalogText";
import { useLocale } from "@/shared/i18n/locale";
import { useMessages } from "@/shared/i18n/messages";
import { Button } from "@/shared/ui/primitives/Button";

export function CategoryFilter({
  value,
  counts,
  onValueChange,
}: {
  readonly value: string;
  /** Number of entries under each tab, shown beside its name. */
  readonly counts?: Readonly<Record<string, number>>;
  readonly onValueChange: (value: string) => void;
}) {
  const messages = useMessages();
  const locale = useLocale();
  return (
    <div
      role="group"
      aria-label={messages.nav.categories}
      className="flex min-w-0 flex-1 overflow-x-auto lg:flex-col lg:overflow-visible"
    >
      {CATALOG_TABS.map(({ id }) => (
        <Button
          key={id}
          aria-pressed={value === id}
          onClick={() => onValueChange(id)}
          className="group/tab min-h-11 shrink-0 gap-1.5 rounded-none border-b-2 border-transparent px-3 text-body-sm whitespace-nowrap hover:bg-transparent aria-pressed:border-ink aria-pressed:font-semibold lg:min-h-9 lg:justify-between lg:border-b-0 lg:border-l-2 lg:px-3.5 lg:hover:bg-field"
        >
          {id === "all" ? messages.sections.all : groupName(id, locale)}
          {/* The count is a visual aid; the button keeps the category name as its name. */}
          {counts?.[id] !== undefined ? (
            <span
              aria-hidden="true"
              className="text-micro leading-6 font-normal text-subtle tabular-nums"
            >
              {counts[id]}
            </span>
          ) : null}
        </Button>
      ))}
    </div>
  );
}
