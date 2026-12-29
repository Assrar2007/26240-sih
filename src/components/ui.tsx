import { useId } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Sparkles } from "lucide-react";
import type { FactorId } from "../analysis";

export function Panel({ title, kicker, actions, children, className = "", id }: {
  title: ReactNode; kicker?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string;
}) {
  const autoId = useId();
  const headingId = id ? `${id}-title` : autoId;
  return (
    <section className={`panel ${className}`} aria-labelledby={headingId} id={id}>
      <div className="panel-head">
        <div>
          {kicker && <p className="kicker">{kicker}</p>}
          <h2 id={headingId}>{title}</h2>
        </div>
        {actions && <div className="panel-actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Notice({ tone = "info", children, title, role }: { tone?: "info" | "warn" | "error" | "success" | "synthetic"; title?: string; children: ReactNode; role?: "alert" | "status" }) {
  const Icon = tone === "error" || tone === "warn" ? AlertTriangle : tone === "success" ? CheckCircle2 : tone === "synthetic" ? Sparkles : Info;
  return (
    <div className={`notice notice-${tone}`} role={role}>
      <Icon size={16} aria-hidden="true" />
      <div>{title && <strong>{title} </strong>}{children}</div>
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">{icon}</span>
      <div><strong>{title}</strong><p>{children}</p></div>
      {action}
    </div>
  );
}

export function SyntheticTag({ children = "Synthetic" }: { children?: ReactNode }) {
  return <span className="tag tag-synthetic">{children}</span>;
}

export function Stat({ label, value, detail, tone = "neutral" }: { label: string; value: ReactNode; detail: ReactNode; tone?: string }) {
  return (
    <div className={`stat stat-${tone}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      <span className="stat-detail">{detail}</span>
    </div>
  );
}

export function Meter({ value, label, tone = "green" }: { value: number; label: string; tone?: string }) {
  const percent = Math.max(0, Math.min(100, value * 100));
  return (
    <div className={`meter meter-${tone}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-label={label}>
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

export const fmtScore = (score: number | null | undefined) => (score === null || score === undefined ? "—" : String(Math.round(score)));
export const fmtPct = (value: number) => `${Math.round(value * 100)}%`;

export function scoreColor(score: number | null): string {
  if (score === null) return "#e4e6e0";
  if (score >= 80) return "#2f7a55";
  if (score >= 70) return "#5a9a6a";
  if (score >= 60) return "#98b56c";
  if (score >= 50) return "#d2c66f";
  return "#d9a86b";
}

export function factorColor(factor: FactorId): string {
  return { slope: "#3f7f5c", geology: "#a8683a", rainfall: "#2f7f9e", landCover: "#6f8a34" }[factor];
}
