import { OnCallScene } from "@/entities/pattern/catalog/on-call/OnCallScene";
import { STORY } from "@/entities/pattern/catalog/on-call/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed month of the on-call model. */
export function OnCallStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <OnCallScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
