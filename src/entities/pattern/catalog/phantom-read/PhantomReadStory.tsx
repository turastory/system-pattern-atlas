import { PhantomReadScene } from "@/entities/pattern/catalog/phantom-read/PhantomReadScene";
import { STORY } from "@/entities/pattern/catalog/phantom-read/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function PhantomReadStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PhantomReadScene runKey={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
