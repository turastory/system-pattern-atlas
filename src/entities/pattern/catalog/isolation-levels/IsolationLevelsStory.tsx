import { IsolationLevelsScene } from "@/entities/pattern/catalog/isolation-levels/IsolationLevelsScene";
import { STORY } from "@/entities/pattern/catalog/isolation-levels/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded history. */
export function IsolationLevelsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <IsolationLevelsScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
