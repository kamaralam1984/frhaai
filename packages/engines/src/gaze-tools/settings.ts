/** Extra eye features on top of the pointer. Shared by the web app and the extension. */
export interface GazeToolSettings {
  /** Look near the bottom or top of the page to scroll it */
  edgeScroll: boolean;
  /** Small links close together: offer them as big buttons instead of guessing */
  chooser: boolean;
  /** Always ask what to do (click, right-click, new tab, drag…) instead of clicking */
  clickMenu: boolean;
  /** Selecting a text field opens the eye keyboard */
  autoKeyboard: boolean;
  /** Look at the right edge to open the tools */
  dock: boolean;
  /** Pause the video when the person looks away, continue when they look back */
  lookAwayPause: boolean;
  /** Remember, on this device only, where on a page the person looked */
  attentionMap: boolean;
}

export const defaultGazeToolSettings: GazeToolSettings = {
  edgeScroll: true,
  chooser: true,
  clickMenu: false,
  autoKeyboard: true,
  dock: true,
  lookAwayPause: true,
  attentionMap: false,
};

export const GAZE_TOOL_LABELS: Record<keyof GazeToolSettings, { label: string; hint: string }> = {
  edgeScroll: { label: "Scroll by looking", hint: "Keep looking near the bottom or top of the page to scroll it slowly." },
  chooser: { label: "Big choices for small links", hint: "When small links sit close together, they are shown as large buttons to choose from." },
  autoKeyboard: { label: "Keyboard for text boxes", hint: "Selecting a text box opens the eye keyboard. Never on password or card fields." },
  dock: { label: "Eye tools on the right edge", hint: "Look at the middle of the right edge to open the tools." },
  clickMenu: { label: "Always show the click menu", hint: "Choose between click, double-click, right-click, new tab and drag every time." },
  lookAwayPause: { label: "Pause video when I look away", hint: "Turn your face away or leave: the video stops, and continues when you look back." },
  attentionMap: { label: "Attention map", hint: "Remembers where you looked on each page. Stays on this device; you can delete it any time." },
};

/** Tool actions that blink, head, hand and voice gestures can be mapped to. */
export const TOOL_ACTIONS = ["eye-tools", "click-menu", "eye-keyboard", "read-text", "reading-mode", "recenter"] as const;
export type ToolAction = (typeof TOOL_ACTIONS)[number];
export const TOOL_ACTION_LABELS: Record<ToolAction, string> = {
  "eye-tools": "🧰 Open eye tools",
  "click-menu": "🖱 Click menu",
  "eye-keyboard": "⌨ Eye keyboard",
  "read-text": "📖 Pick text (copy, translate, read)",
  "reading-mode": "👓 Reading mode on / off",
  recenter: "🎯 Re-centre pointer",
};
export const isToolAction = (a: string): a is ToolAction => (TOOL_ACTIONS as readonly string[]).includes(a);
