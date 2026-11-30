# Stage kit

Building blocks for an entry's simulation stage and card thumbnail. Circuit Breaker and Retry Storm are the reference entries (`entities/pattern/catalog/circuit-breaker/`, `retry-storm/`).

## Rules the kit encodes

- Strong colour is state only: `fail` (failure, red), `block` (OPEN, rejection, amplification, amber), `probe` (HALF_OPEN, trial calls, blue). Healthy traffic is ink, idle is grey.
- Node fills are very light role pastels (`client`, `gate`, `service`, `store`, `queue`, `cache`, `worker`). A state tone on a node replaces its fill and outline.
- The number that matters sits next to what it measures, large and in mono (`ValueLabel`). No stats panel.
- Controls sit in columns named after the part they change. Each shows a short label, the real config name in mono and the value in mono. Helper sentences go in an `InfoTip`, never on the stage.
- The stage is light in both themes. Colours come from the `stage-*`, `state-*` and `role-*` tokens in `app/styles/global.css` through `palette.ts` (CSS variables with light fallbacks).

## Files

| File                                                              | What it gives                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `palette.ts`                                                      | `Tone` (`idle`, `on`, `fail`, `block`, `probe`), `Role`, `toneColor`, `toneInk`, `STATE`, `ROLE_FILL`                                                                                                                                                                   |
| `geometry.ts`                                                     | `Point`, `pointAt(points, t)`, `curve(from, c1, c2, to)`, `quad(from, control, to)`, `pathD`. Lanes are polylines, so packet positions need no DOM                                                                                                                      |
| `diagram.tsx`                                                     | SVG pieces: `Diagram`, `Node` (glyph, label, `tone`, `countdown` ring), `Glyph` (client, users, service, database, queue, cache, worker, breaker switch), `TxLane`, `Lane` (+ `loadWeight`), `Packet`, `StepBadge`, `ValueLabel`, `Label`, `LoopMark`, `Meter`, `Cells` |
| `charts.tsx`                                                      | `StateDiagram`, `BarStrip`, `LineStrip`, `BandRow`, `StripAxis`, `Legend`                                                                                                                                                                                               |
| `panel.tsx`                                                       | `ControlColumns`, `ControlColumn` (`restarts`, `tip`), `RangeControl`, `ChoiceControl`, `SwitchControl`, `ActionButton`, `InfoTip`, `Segmented`                                                                                                                         |
| `transport.tsx`                                                   | `SimStage` (used by the detail page wrapper) and `useStageClock(advance, nowMs, status?)` for demos                                                                                                                                                                     |
| `useStageWidth.ts`                                                | Container width, to switch between a wide and a narrow diagram layout                                                                                                                                                                                                   |
| `useTicker.ts`, `useLoopTime.ts`, `useReducedMotion.ts`, `rng.ts` | Clock and randomness, unchanged                                                                                                                                                                                                                                         |
| `visuals.tsx`, `controls.tsx`                                     | The old primitives. Kept only for outbox and write skew until they are ported; don't use them in new entries                                                                                                                                                            |

## Building a demo

1. Keep the model pure in `simulation.ts`. Put drawing helpers that the demo and the thumbnail share in `stage.ts` (packet positions per hop, tones per hop, chart cells).
2. In `<Name>Demo.tsx`, call `useStageClock((ms) => { sim.advance(ms); rerender(); }, sim.now, status)`. Don't draw a playback bar: the stage wrapper shows play/pause, step (+0.5 s), speed, the clock, the `status` chip and start over. A model that moves in fixed ticks must carry the remainder of short frames (see `RetryStormDemo`).
3. Lay the diagram out twice in user units, wide (about 1000 units) and narrow (about 400 units, vertical when the chain is long), and pick with `useStageWidth(ref) < 640`. Don't shrink one layout to phone width.
4. Draw in this order: lanes, nodes, packets, step badges, values. Badges go over packets so the numbers stay readable.
5. Put controls in `ControlColumns` under the diagram, and the time strip (`BarStrip` or `LineStrip` with a `BandRow` and `Legend`) under or above them.
6. Copy lives in `copy.ts` for `ko` and `en`. One point per label, no sentences on the stage.

## Thumbnail

`<Name>Thumbnail.tsx` draws into `ThumbStage` (176 x 112) with a `Diagram width={176} height={112}`, driven by `useLoopTime`. It replays the demo's scenario through the same model and `stage.ts`, imports nothing from the Demo file, and leaves node labels out (glyphs and role colours carry them). Use one state value and one small strip at most.
