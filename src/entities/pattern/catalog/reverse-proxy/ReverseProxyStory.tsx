import { ReverseProxyScene } from "@/entities/pattern/catalog/reverse-proxy/ReverseProxyScene";
import { STORY } from "@/entities/pattern/catalog/reverse-proxy/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function ReverseProxyStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ReverseProxyScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
