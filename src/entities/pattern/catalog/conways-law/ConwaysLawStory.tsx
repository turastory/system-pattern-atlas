import { ConwaysLawScene } from "@/entities/pattern/catalog/conways-law/ConwaysLawScene";
import { STORY } from "@/entities/pattern/catalog/conways-law/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the organization model. */
export function ConwaysLawStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ConwaysLawScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
