import { DnsFailoverScene } from "@/entities/pattern/catalog/dns-failover/DnsFailoverScene";
import { STORY } from "@/entities/pattern/catalog/dns-failover/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: local runs with BIND, Unbound and a health checker. */
export function DnsFailoverStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DnsFailoverScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
