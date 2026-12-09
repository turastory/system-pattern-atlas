import { ByzantineGeneralsScene } from "@/entities/pattern/catalog/byzantine-generals/ByzantineGeneralsScene";
import { STORY } from "@/entities/pattern/catalog/byzantine-generals/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each drawing a run of OM(1), SM(1) or a recorded tally. */
export function ByzantineGeneralsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ByzantineGeneralsScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
