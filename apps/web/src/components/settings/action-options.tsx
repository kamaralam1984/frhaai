import { ACTION_GROUPS, ACTION_LABELS, SOURCE_EXCLUDES } from "@/lib/engines/input-settings";

/** <option>s grouped by kind (Basic / Video / Reactions / Control) for a gesture source. */
export function ActionOptions({ source }: { source: keyof typeof SOURCE_EXCLUDES }) {
  const skip = SOURCE_EXCLUDES[source];
  return (
    <>
      {ACTION_GROUPS.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.actions.filter((a) => !skip.includes(a)).map((a) => (
            <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
