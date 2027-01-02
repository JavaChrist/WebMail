import {
  keyLabels,
  keysOf,
  SHORTCUT_GROUPS,
  WRITING_SHORTCUTS,
  type ShortcutProfile,
} from "@/lib/shortcuts";

function Keys({ keys }: { keys: string }) {
  return (
    <span className="flex flex-none items-center gap-1 text-xs text-muted">
      {keyLabels(keys).map((step, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && "puis"}
          {step.map((key) => (
            <kbd
              key={key}
              className="min-w-[24px] rounded-md border bg-subtle px-1.5 py-0.5 text-center font-sans font-medium text-ink"
            >
              {key}
            </kbd>
          ))}
        </span>
      ))}
    </span>
  );
}

/** Touches d'un profil, rangées par page. */
export default function ShortcutList({
  profile,
}: {
  profile: Exclude<ShortcutProfile, "none">;
}) {
  const groups = [
    ...SHORTCUT_GROUPS.map(({ title, items }) => ({
      title,
      items: items.map((item) => ({ label: item.label, keys: keysOf(item.keys, profile) })),
    })),
    { title: "Pendant la saisie", items: WRITING_SHORTCUTS },
  ];
  return (
    <div className="gap-x-10 md:columns-2">
      {groups.map(({ title, items }) => (
        <section key={title} className="mb-6 break-inside-avoid">
          <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
          <dl>
            {items.map(({ label, keys }) => (
              <div key={label} className="flex min-h-[32px] items-center gap-3 text-sm">
                <dt className="min-w-0 flex-1">{label}</dt>
                <dd>
                  <Keys keys={keys} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
