import { RepositoryScene } from "@/entities/pattern/catalog/repository/RepositoryScene";
import { STORY } from "@/entities/pattern/catalog/repository/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the shop lab. */
export function RepositoryStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RepositoryScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
