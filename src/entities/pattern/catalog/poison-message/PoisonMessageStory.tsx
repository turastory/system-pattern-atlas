import { PoisonMessageScene } from "@/entities/pattern/catalog/poison-message/PoisonMessageScene";
import { STORY } from "@/entities/pattern/catalog/poison-message/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the model. */
export function PoisonMessageStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PoisonMessageScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
