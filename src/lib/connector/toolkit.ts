import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ApiError } from "@/lib/mail/apiAuth";
import type { Caller } from "./grants";
import { record } from "./journal";

/** Ce que fait un outil : Claude et ChatGPT s'en servent pour demander confirmation. */
const HINTS = {
  read: { readOnlyHint: true },
  add: { readOnlyHint: false, destructiveHint: false },
  change: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  delete: { readOnlyHint: false, destructiveHint: true },
  /** Atteint d'autres personnes, sans retour possible. */
  send: { readOnlyHint: false, destructiveHint: true },
} as const;

export interface ToolContext extends Caller {
  /** Adresse de WebMail, pour les liens rendus à l'assistant. */
  origin: string;
}

interface ToolConfig<S extends z.ZodRawShape> {
  title: string;
  description: string;
  kind: keyof typeof HINTS;
  input: S;
}

export type AddTool = <S extends z.ZodRawShape>(
  name: string,
  config: ToolConfig<S>,
  run: (args: z.output<z.ZodObject<S>>) => Promise<unknown>
) => void;

export type ToolSet = (tool: AddTool, context: ToolContext) => void;

const text = (value: unknown) => ({
  content: [
    { type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value) },
  ],
});

/** Enregistre des outils dont une panne ne montre jamais de détail interne. */
export function toolAdder(server: McpServer, context: ToolContext): AddTool {
  return (name, { title, description, kind, input }, run) => {
    const schema = z.object(input);
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema: schema,
        annotations: { title, openWorldHint: kind === "send", ...HINTS[kind] },
      },
      async (args: unknown) => {
        try {
          const result = await run(args as z.output<typeof schema>);
          await record(context, name, args, (result as { status?: string })?.status ?? "fait");
          return text(result);
        } catch (error) {
          if (!(error instanceof ApiError)) {
            console.error(`Connecteur, ${name}:`, error instanceof Error ? error.message : error);
          }
          await record(context, name, args, error instanceof ApiError ? "refusé" : "erreur");
          const message = error instanceof ApiError ? error.message : "Erreur de WebMail : l'action n'est pas confirmée, ne la répète pas";
          return { ...text(message), isError: true };
        }
      }
    );
  };
}

/** Identifiant de document fourni par l'assistant. */
export function docId(value: string): string {
  if (!/^[\w-]{1,200}$/.test(value)) throw new ApiError("Élément introuvable", 404);
  return value;
}

/** Minuscules sans accents : « reçue » se trouve avec « recue ». */
export const normalize = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Vrai si tous les mots de `query` figurent dans les textes. */
export function includesAll(query: string | undefined, values: unknown[]): boolean {
  const words = normalize(query ?? "").split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const all = normalize(values.filter((v) => typeof v === "string").join(" "));
  return words.every((w) => all.includes(w));
}
