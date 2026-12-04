import { AutomergeScene } from "@/entities/pattern/catalog/crdt/AutomergeScene";
import { CrdtScene } from "@/entities/pattern/catalog/crdt/CrdtScene";
import { STORY } from "@/entities/pattern/catalog/crdt/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of three merging replicas, then the recorded Automerge run. */
export function CrdtStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene:
      chapter.scene === "automerge" ? <AutomergeScene /> : <CrdtScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
