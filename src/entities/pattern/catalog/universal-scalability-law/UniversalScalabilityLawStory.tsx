import { STORY } from "@/entities/pattern/catalog/universal-scalability-law/story";
import { UslScene } from "@/entities/pattern/catalog/universal-scalability-law/UslScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each plotting recorded Go benchmark runs against a fitted law. */
export function UniversalScalabilityLawStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <UslScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
