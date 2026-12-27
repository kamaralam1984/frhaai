export const FLAGS = [
  { key: "registration", label: "Allow new account sign-ups", default: true },
  { key: "sync", label: "Settings sync for signed-in users", default: true },
  { key: "cloud-ai", label: "Optional cloud AI features (also needs Paid/Auto mode)", default: false },
] as const;
