export interface FrhaDesktop {
  version: string;
  platform: string;
  screen: () => Promise<{ width: number; height: number; scaleFactor: number }>;
  accessibility: (prompt: boolean) => Promise<boolean>;
  moveCursor: (x: number, y: number) => void;
  click: () => Promise<boolean>;
  /** Missing in desktop app versions before 0.2. */
  scroll?: (steps: number) => Promise<boolean>;
  keepAwake?: (on: boolean) => Promise<boolean>;
  shortcut?: (name: string) => Promise<boolean>;
  fullscreen: (on: boolean) => Promise<boolean>;
  onStop: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    frhaDesktop?: FrhaDesktop;
  }
}

export {};
