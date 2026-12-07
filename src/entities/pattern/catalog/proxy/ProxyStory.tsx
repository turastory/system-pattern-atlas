import { ProxyScene } from "@/entities/pattern/catalog/proxy/ProxyScene";
import { STORY } from "@/entities/pattern/catalog/proxy/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the report store lab. */
export function ProxyStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ProxyScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
