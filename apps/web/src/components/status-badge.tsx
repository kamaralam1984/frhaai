import { Badge } from "@/components/ui/badge";
import { statusLabel, type BuildStatus } from "@/content/site-content";

export function StatusBadge({ status }: { status: BuildStatus }) {
  const tone = status === "available" ? "success" : status === "in-development" ? "accent" : "neutral";
  return (
    <Badge tone={tone} dot>
      {statusLabel[status]}
    </Badge>
  );
}
