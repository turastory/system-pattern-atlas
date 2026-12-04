import { CausalScene } from "@/entities/pattern/catalog/causal-consistency/CausalScene";
import { MongoSessionScene } from "@/entities/pattern/catalog/causal-consistency/MongoSessionScene";
import { STORY } from "@/entities/pattern/catalog/causal-consistency/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of the causal store, then the recorded MongoDB run. */
export function CausalConsistencyStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene:
      chapter.scene === "mongo" ? <MongoSessionScene /> : <CausalScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
