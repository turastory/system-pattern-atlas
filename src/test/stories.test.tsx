import { composeStories, setProjectAnnotations } from "@storybook/react-vite";
import { render } from "@testing-library/react";
import type { ComponentType } from "react";
import { describe, expect, it } from "vitest";

import preview from "@storybook-config/preview";

// Apply the same decorators and globals as Storybook (theme on <html>).
setProjectAnnotations(preview);

type StoryModule = Parameters<typeof composeStories>[0];

const modules = import.meta.glob<StoryModule>("/src/**/*.stories.tsx", { eager: true });

describe("stories", () => {
  for (const [path, module] of Object.entries(modules)) {
    // Composed stories are plain React components with all annotations applied.
    const stories = Object.entries(composeStories(module)) as [string, ComponentType][];

    it.each(stories)(`${path} › %s renders`, (_name, Story) => {
      const { container } = render(<Story />);
      expect(container.innerHTML).not.toBe("");
    });
  }
});
