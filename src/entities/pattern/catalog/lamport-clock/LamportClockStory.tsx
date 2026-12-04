import { ClusterTimeScene } from "@/entities/pattern/catalog/lamport-clock/ClusterTimeScene";
import { SpaceTimeScene } from "@/entities/pattern/catalog/lamport-clock/SpaceTimeScene";
import { STORY } from "@/entities/pattern/catalog/lamport-clock/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs on a space-time diagram, then the recorded MongoDB run. */
export function LamportClockStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene:
      chapter.scene === "mongo" ? <ClusterTimeScene /> : <SpaceTimeScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
