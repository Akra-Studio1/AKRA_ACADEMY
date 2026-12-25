// Точка входа Remotion: один и тот же каркас собирает любой урок. Файл урока подставляется через @lesson (см. render.mjs).
import "@fontsource-variable/inter";
import React from "react";
import { AbsoluteFill, Composition, registerRoot, Sequence } from "remotion";
import { BeatsProvider, FPS, H, Stage, W, type Beat } from "./engine";
import { SCENES, TAG, Title, TITLE_AFTER } from "@lesson";

export type Timeline = { total: number; title: { from: number; dur: number }; scenes: { from: number; dur: number; beats: Beat[] }[] };
const Lesson = ({ tl }: { tl: Timeline }) => <AbsoluteFill style={{ background: "#202522" }}>
  {SCENES.map(({ c: Scene, dark, chapter }, i) => { const s = tl.scenes[i]; return s && <Sequence key={i} from={s.from} durationInFrames={s.dur} name={chapter || "Вступление"}><AbsoluteFill style={{ background: dark ? "#202522" : "#F1F1EA" }} /><BeatsProvider value={s.beats}><Stage dur={s.dur} dark={dark} chapter={chapter} tag={TAG}><Scene /></Stage></BeatsProvider></Sequence>; })}
  {TITLE_AFTER >= 0 && <Sequence from={tl.title.from} durationInFrames={tl.title.dur} name="Титр"><Title /></Sequence>}
</AbsoluteFill>;
const empty: Timeline = { total: 30, title: { from: 0, dur: 1 }, scenes: [] };
registerRoot(() => <Composition id="Lesson" component={Lesson} width={W} height={H} fps={FPS} durationInFrames={30} defaultProps={{ tl: empty }} calculateMetadata={({ props }) => ({ durationInFrames: props.tl.total })} />);
