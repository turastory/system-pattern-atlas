import { DnsResolutionScene } from "@/entities/pattern/catalog/dns-resolution/DnsResolutionScene";
import { STORY } from "@/entities/pattern/catalog/dns-resolution/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: local runs with BIND, Unbound, a Go client and a JVM client. */
export function DnsResolutionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DnsResolutionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
