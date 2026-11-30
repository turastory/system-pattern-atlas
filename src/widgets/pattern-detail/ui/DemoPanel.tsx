import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

import type { Pattern } from "@/entities/pattern/model/pattern";
import { PatternPreview } from "@/widgets/pattern-detail/ui/PatternPreview";

/** Older links point at the implementation section; the code now lives in the `#code` section. */
export const IMPLEMENTATION_ID = "implementation";

/**
 * The live simulation stage. It runs the full width and carries its own transport row (see
 * PatternPreview); the code examples are a section of the detail body. A link to the old
 * `#implementation` anchor is sent on to `#code`.
 */
export function DemoPanel({ pattern }: { readonly pattern: Pattern }) {
  const { hash, pathname, search } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (hash === `#${IMPLEMENTATION_ID}`)
      void navigate(`${pathname}${search}#code`, { replace: true });
  }, [hash, pathname, search, navigate]);

  return <PatternPreview loadPreview={pattern.loadPreview} />;
}
