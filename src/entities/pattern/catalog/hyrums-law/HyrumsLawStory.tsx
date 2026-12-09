import { HyrumsLawScene } from "@/entities/pattern/catalog/hyrums-law/HyrumsLawScene";
import { STORY } from "@/entities/pattern/catalog/hyrums-law/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the library lab or the model. */
export function HyrumsLawStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HyrumsLawScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
