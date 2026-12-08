import { ContractTestingScene } from "@/entities/pattern/catalog/contract-testing/ContractTestingScene";
import { STORY } from "@/entities/pattern/catalog/contract-testing/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the contract-testing lab. */
export function ContractTestingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ContractTestingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
