import { LostUpdateScene } from "@/entities/pattern/catalog/lost-update/LostUpdateScene";
import { STORY } from "@/entities/pattern/catalog/lost-update/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function LostUpdateStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LostUpdateScene runKey={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
