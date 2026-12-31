"use client";

import { HardDrive } from "lucide-react";

interface MailQuotaProps {
  /** Espace utilisé en Mo (null si indisponible). */
  usedMb?: number | null;
  /** Quota total en Mo (null si indisponible). */
  quotaMb?: number | null;
  loading?: boolean;
  collapsed?: boolean;
}

function formatSize(mb: number): string {
  if (mb >= 1024) {
    const go = mb / 1024;
    return `${go % 1 === 0 ? go : go.toFixed(1)} Go`;
  }
  return `${Math.round(mb)} Mo`;
}

export default function MailQuota({
  usedMb,
  quotaMb,
  loading = false,
  collapsed = false,
}: MailQuotaProps) {
  const available =
    typeof usedMb === "number" && typeof quotaMb === "number" && quotaMb > 0;

  const ratio = available ? Math.min((usedMb as number) / (quotaMb as number), 1) : 0;
  const percent = Math.round(ratio * 100);
  const barColor =
    ratio > 0.9 ? "bg-red-500" : ratio > 0.75 ? "bg-amber-500" : "bg-accent";

  if (collapsed) {
    if (!available) return null;
    return (
      <div
        className="flex flex-col items-center py-3"
        title={`${formatSize(usedMb as number)} utilisés sur ${formatSize(
          quotaMb as number
        )}`}
      >
        <HardDrive
          size={18}
          className={"text-muted"}
        />
        <div
          className="mt-2 w-1.5 h-12 rounded-full overflow-hidden bg-line"
        >
          <div
            className={`w-full ${barColor}`}
            style={{ height: `${percent}%`, marginTop: `${100 - percent}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="px-3 py-3 border-t text-xs border-line text-muted"
    >
      <div className="flex items-center gap-1.5 mb-1.5 font-medium">
        <HardDrive size={14} />
        <span>Espace utilisé</span>
      </div>

      {loading ? (
        <div className="opacity-70">Calcul en cours…</div>
      ) : available ? (
        <>
          <div
            className="w-full h-1.5 rounded-full overflow-hidden bg-line"
          >
            <div
              className={`h-full rounded-full ${barColor}`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="mt-1.5">
            {formatSize(usedMb as number)} utilisés sur{" "}
            {formatSize(quotaMb as number)}
          </div>
        </>
      ) : (
        <div className="opacity-70">Quota indisponible</div>
      )}
    </div>
  );
}
