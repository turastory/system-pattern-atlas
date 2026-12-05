import { ClockSkewScene } from "@/entities/pattern/catalog/clock-skew/ClockSkewScene";
import { STORY } from "@/entities/pattern/catalog/clock-skew/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed timeline of the clock skew model. */
export function ClockSkewStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ClockSkewScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
