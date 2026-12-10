import React from "react";
import { Composition } from "remotion";
import "./fonts";
import { Video } from "./Video";
import { sceneFrames } from "./theme";

const FPS = 30;
export const Root: React.FC = () => (
  <Composition id="InnovasolFV" component={Video} durationInFrames={sceneFrames(FPS).total} fps={FPS} width={1080} height={1920} />
);
