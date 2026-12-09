import { FallaciesScene } from "@/entities/pattern/catalog/fallacies-distributed/FallaciesScene";
import { STORY } from "@/entities/pattern/catalog/fallacies-distributed/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping charge calls or fetches over the fake network. */
export function FallaciesDistributedStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FallaciesScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
