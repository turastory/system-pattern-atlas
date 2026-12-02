import { JitterScene } from "@/entities/pattern/catalog/jitter/JitterScene";
import { STORY } from "@/entities/pattern/catalog/jitter/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the jitter model. */
export function JitterStory() {
  const chapters = STORY[useLocale()].map((chapter) => ({
    ...chapter,
    scene: <JitterScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} />;
}
