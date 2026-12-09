import { ExtraneousScene } from "@/entities/pattern/catalog/extraneous-fetching/ExtraneousScene";
import { STORY } from "@/entities/pattern/catalog/extraneous-fetching/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters over the recorded SQLite runs: fetch and filter, then ask the database. */
export function ExtraneousFetchingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ExtraneousScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
