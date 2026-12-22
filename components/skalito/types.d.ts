export type SkalitoState =
  | "idle"
  | "curious"
  | "thinking"
  | "talking"
  | "happy"
  | "alert"
  | "critical"
  | "sleeping"
  | "static";

export type SkalitoLook =
  | "auto"
  | "center"
  | "left"
  | "right"
  | "up"
  | "down"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export type SkalitoEvent = "wave" | "blink" | "doubleblink" | "point" | "celebrate" | "tap";

export interface SkalitoAnimatedOptions {
  state?: SkalitoState;
  look?: SkalitoLook;
  size?: number;
  theme?: "auto" | "dark" | "light";
  renderer?: "auto" | "webgl" | "svg";
  label?: string;
}

export interface SkalitoAnimatedElement extends HTMLElement {
  state: SkalitoState;
  look: SkalitoLook;
  size: number;
  setState(state: SkalitoState): string;
  lookAt(look: SkalitoLook | { x: number; y: number }): void;
  lookAtElement(element: Element | null): void;
  setTheme(mode: "auto" | "dark" | "light"): void;
  setRendererMode(mode: "auto" | "webgl" | "svg"): void;
  wave(): void;
  blink(): void;
  doubleBlink(): void;
  point(): void;
  celebrate(): void;
  tap(nx?: number, ny?: number): void;
  wake(): string | undefined;
}
