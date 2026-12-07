import { SymptomScene } from "@/entities/pattern/catalog/symptom-based-alerting/SymptomScene";
import { STORY } from "@/entities/pattern/catalog/symptom-based-alerting/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a view of one recorded run with three incidents. */
export function SymptomStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SymptomScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
