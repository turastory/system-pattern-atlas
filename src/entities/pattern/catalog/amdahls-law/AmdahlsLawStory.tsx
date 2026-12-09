import { AmdahlsLawScene } from "@/entities/pattern/catalog/amdahls-law/AmdahlsLawScene";
import { STORY } from "@/entities/pattern/catalog/amdahls-law/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model curves, then recorded benchmark runs of the snippet's Job. */
export function AmdahlsLawStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <AmdahlsLawScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
