/**
 * Marketing copy in one place. Rule: describe what is built and what is planned
 * honestly. Status values must match IMPLEMENTATION_STATUS.md.
 */
export type BuildStatus = "available" | "in-development" | "planned";

export const statusLabel: Record<BuildStatus, string> = {
  available: "Available",
  "in-development": "In development",
  planned: "Planned",
};

export const controlMethods = [
  {
    id: "eye",
    name: "Eye tracking",
    summary: "Move a pointer by looking at the screen.",
    detail:
      "Your webcam follows your eyes. A short calibration teaches the software where you are looking. The pointer gently snaps to nearby buttons so you don’t need pixel-perfect aim, and resting your gaze on a target selects it.",
    goodFor: "Pointing and selecting without hands",
    status: "available" as BuildStatus,
  },
  {
    id: "blink",
    name: "Blink actions",
    summary: "Click with a deliberate blink or a wink.",
    detail:
      "Ordinary blinking is ignored. Clicks come only from deliberate patterns you choose, such as a long blink, a double blink or a single-eye wink, with cooldowns that prevent accidents.",
    goodFor: "Confirming a selection",
    status: "available" as BuildStatus,
  },
  {
    id: "face",
    name: "Face and head movement",
    summary: "Scroll or go back with a nod or turn of the head.",
    detail:
      "Tilt, nod, turn, open your mouth or smile. Each movement can be switched on or off and mapped to an action. Dead zones keep small involuntary movements from triggering anything.",
    goodFor: "Scrolling and navigation",
    status: "available" as BuildStatus,
  },
  {
    id: "hand",
    name: "Hand gestures",
    summary: "Open palm, fist, thumbs-up, point and swipe.",
    detail:
      "Recognised on your device from the same camera. Useful when your hands are free but you would rather not touch the computer, for example in a kitchen, lab or workshop.",
    goodFor: "Quick commands from a distance",
    status: "available" as BuildStatus,
  },
  {
    id: "voice",
    name: "Voice commands",
    summary: "Speak in Hindi or English.",
    detail:
      "“Scroll down”, “go back”, “keyboard kholo”. The app always shows whether speech is processed in the cloud by your browser or offline on your device, and asks before doing anything sensitive.",
    goodFor: "Navigation, search and typing",
    status: "available" as BuildStatus,
  },
] as const;

export const howItWorks = [
  {
    step: "01",
    title: "Allow the camera",
    body: "Open the app in your browser and allow camera access. A setup check tells you if the light is too low or your face is off-centre.",
  },
  {
    step: "02",
    title: "Calibrate in under a minute",
    body: "Look at a few dots on the screen. The software learns how your eyes map to the screen. You can recalibrate anytime.",
  },
  {
    step: "03",
    title: "Choose how you want to control",
    body: "Eyes, blinks, head movement, hand gestures, voice or any mix. Turn each one on or off and set your own sensitivity.",
  },
  {
    step: "04",
    title: "Use it everywhere",
    body: "Type, talk with the communication board and browse. A browser extension brings the same controls to other websites.",
  },
] as const;

export const accessibilityBenefits = [
  {
    title: "Communication board",
    body: "Picture tiles like “Pani chahiye” or “Dard ho raha hai” that are spoken aloud when selected, in Hindi or English.",
  },
  {
    title: "Emergency alert",
    body: "A protected gesture sounds an alarm and can notify a caregiver, with a short cancel window to stop false alarms.",
  },
  {
    title: "No account needed",
    body: "Everything essential works without signing up or typing a password. Settings are saved on the device.",
  },
  {
    title: "Scanning mode",
    body: "For people who cannot move their eyes reliably: options highlight one by one and a blink selects.",
  },
  {
    title: "Rest mode",
    body: "Look at a corner of the screen to pause all actions, so reading never turns into accidental clicks.",
  },
  {
    title: "Caregiver setup",
    body: "A guided flow lets a family member or therapist position the camera and calibrate on the user’s behalf.",
  },
] as const;

export const supportMatrix = [
  { platform: "Chrome on Windows, macOS, Linux", vision: "Full", voice: "Cloud (browser)", note: "Recommended" },
  { platform: "Microsoft Edge", vision: "Full", voice: "Cloud (browser)", note: "" },
  { platform: "Firefox", vision: "Full", voice: "Offline engine (planned)", note: "No built-in speech recognition" },
  { platform: "Safari on macOS", vision: "Expected", voice: "Limited", note: "Being tested" },
  { platform: "Chrome on Android", vision: "Expected", voice: "Cloud (browser)", note: "Front camera, lower accuracy" },
  { platform: "Safari on iPhone and iPad", vision: "Limited", voice: "Limited", note: "Platform restrictions apply" },
] as const;

export const faqs = [
  {
    q: "Do I need special hardware?",
    a: "No. Frha AI is designed for the ordinary webcam built into most laptops, or any USB webcam. Dedicated infrared eye trackers are more precise. We design around webcam limits with large targets, a pointer that snaps to buttons and zoom-to-click.",
  },
  {
    q: "Is my camera video uploaded anywhere?",
    a: "No. Face, eye and hand tracking run inside your browser on your own device. Video frames are never sent to our servers, and we do not store video, audio or face data.",
  },
  {
    q: "Will normal blinking cause accidental clicks?",
    a: "No. Natural blinks are ignored by default. Clicks only come from deliberate patterns you choose, and every action has adjustable thresholds and cooldowns.",
  },
  {
    q: "Does it work in Hindi?",
    a: "Yes, that is a core goal. Voice commands, the eye keyboard and the communication board support Hindi and English where the speech engine on your device supports them.",
  },
  {
    q: "Does it work with glasses?",
    a: "Usually yes, though reflections from strong lights can reduce accuracy. The setup check will tell you if lighting is a problem, and recalibrating helps.",
  },
  {
    q: "Can it control my whole computer?",
    a: "A website can only control itself. The browser extension extends control to other websites. Control of desktop apps such as Word requires the planned desktop app.",
  },
  {
    q: "How much does it cost?",
    a: "Core features are free for individuals, and they will stay free. Organisations such as hospitals, schools and NGOs will have paid plans with deployment support.",
  },
  {
    q: "Is it a medical device?",
    a: "No. Frha AI is general-purpose assistive software. It does not diagnose, treat or monitor any condition and should not replace emergency services.",
  },
  {
    q: "Is it ready to use today?",
    a: "Yes, in early access. Eye tracking with calibration, blink and head gestures, hand gestures, Hindi and English voice commands, the eye keyboard and the communication board all work in your browser today. We are still testing with real users, so expect improvements. The browser extension for other websites is coming next.",
  },
] as const;
