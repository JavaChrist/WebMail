"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { APPS } from "@/components/apps";
import { useSettings } from "@/context/SettingsContext";
import { moveApp } from "@/lib/apps";
import IconTile from "./IconTile";
import { Card, Rows } from "./ui";

const ARROW =
  "flex h-10 w-10 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-30";

/** Applications de la barre de gauche : lesquelles, et dans quel ordre. */
export default function AppsCard() {
  const { settings, update } = useSettings();
  const { apps, hiddenApps } = settings.general;

  return (
    <Card title="Barre des applications" description="Applications affichées et leur ordre">
      <Rows>
        {apps.map((path, i) => {
          const { icon, label, color } = APPS[path];
          return (
            <div key={path} className="flex items-center gap-1 pr-2">
              <label className="flex min-h-[54px] flex-1 cursor-pointer items-center gap-3 pl-4 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={!hiddenApps.includes(path)}
                  onChange={(e) =>
                    update("general", {
                      hiddenApps: e.target.checked
                        ? hiddenApps.filter((p) => p !== path)
                        : [...hiddenApps, path],
                    })
                  }
                  className="h-[18px] w-[18px] flex-none"
                />
                <IconTile icon={icon} color={color} />
                {label}
              </label>
              {([-1, 1] as const).map((step) => {
                const Arrow = step < 0 ? ArrowUp : ArrowDown;
                const name = `${step < 0 ? "Monter" : "Descendre"} ${label}`;
                return (
                  // Pas de `disabled` : arrivé au bout, le bouton garde le clavier.
                  <button
                    key={step}
                    type="button"
                    title={name}
                    aria-label={name}
                    aria-disabled={!apps[i + step]}
                    onClick={() => update("general", { apps: moveApp(apps, path, step) })}
                    className={ARROW}
                  >
                    <Arrow size={17} />
                  </button>
                );
              })}
            </div>
          );
        })}
      </Rows>
      <p className="text-[13px] text-muted">
        Une application masquée reste dans le menu du logo, et dans la barre du téléphone.
      </p>
    </Card>
  );
}
