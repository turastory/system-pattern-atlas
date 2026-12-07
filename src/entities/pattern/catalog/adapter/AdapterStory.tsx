import { AdapterScene } from "@/entities/pattern/catalog/adapter/AdapterScene";
import { STORY } from "@/entities/pattern/catalog/adapter/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the shop lab. */
export function AdapterStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <AdapterScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
