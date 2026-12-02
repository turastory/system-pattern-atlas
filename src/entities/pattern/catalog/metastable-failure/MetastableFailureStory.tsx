import { MetastableScene } from "@/entities/pattern/catalog/metastable-failure/MetastableScene";
import { STORY } from "@/entities/pattern/catalog/metastable-failure/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the metastable failure model. */
export function MetastableFailureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MetastableScene run={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
