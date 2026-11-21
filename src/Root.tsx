import { Composition } from "remotion";
import { animations } from "./projects/registry";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {animations.map((a) => (
        <Composition
          key={a.id}
          id={a.id}
          component={a.component}
          durationInFrames={a.durationInFrames}
          fps={a.fps ?? 30}
          width={a.width ?? 1920}
          height={a.height ?? 1080}
          defaultProps={a.defaultProps ?? {}}
        />
      ))}
    </>
  );
};
