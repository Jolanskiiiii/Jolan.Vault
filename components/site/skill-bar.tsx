import { ProgressBar } from "@/components/ui/status";

/**
 * A proficiency bar straight from the owner's 0–100 level value. The number is
 * printed next to the label so the reading never depends on colour or width.
 */
export function SkillBar({ name, level }: { name: string; level: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(level)));
  return (
    <li>
      <ProgressBar value={clamped} label={name} tone="accent" />
    </li>
  );
}
