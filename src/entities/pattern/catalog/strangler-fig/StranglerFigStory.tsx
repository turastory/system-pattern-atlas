import { StranglerFigScene } from "@/entities/pattern/catalog/strangler-fig/StranglerFigScene";
import { STORY } from "@/entities/pattern/catalog/strangler-fig/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: fixed runs of the facade model. */
export function StranglerFigStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <StranglerFigScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
