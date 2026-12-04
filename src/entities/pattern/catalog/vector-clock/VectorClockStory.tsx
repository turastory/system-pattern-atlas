import { RiakScene } from "@/entities/pattern/catalog/vector-clock/RiakScene";
import { STORY } from "@/entities/pattern/catalog/vector-clock/story";
import { VersionScene } from "@/entities/pattern/catalog/vector-clock/VersionScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of one cart's versions, with the recorded Riak run. */
export function VectorClockStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "riak" ? <RiakScene /> : <VersionScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
