import { AbsoluteFill, Composition } from "remotion";
import { animations } from "./projects/registry";
import { THEME } from "./lib/theme";

/** 所有 composition 共用同一套背景、文字色与字体。 */
const withTheme = (Component: React.FC): React.FC => {
  const ThemedScene: React.FC = () => (
    <AbsoluteFill
      style={{
        background: THEME.bg,
        color: THEME.fg,
        fontFamily: THEME.fontFamily,
      }}
    >
      <Component />
    </AbsoluteFill>
  );
  return ThemedScene;
};

const themedAnimations = animations.map((animation) => ({
  ...animation,
  component: withTheme(animation.component),
}));

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {themedAnimations.map((a) => (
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
