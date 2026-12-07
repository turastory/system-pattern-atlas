import { ServiceDiscoveryScene } from "@/entities/pattern/catalog/service-discovery/ServiceDiscoveryScene";
import { STORY } from "@/entities/pattern/catalog/service-discovery/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: local runs with Consul, a caching resolver and a Go client. */
export function ServiceDiscoveryStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ServiceDiscoveryScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
