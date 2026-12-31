import type { SectionId } from "@/components/settings/sections";

/**
 * La fenêtre des réglages vit dans l'adresse (`?reglages=courrier`) : elle
 * s'ouvre par un lien et se ferme avec le bouton retour du téléphone.
 */
export const SETTINGS_PARAM = "reglages";
/** Nombre d'étapes d'historique ajoutées par la fenêtre. */
const DEPTH = "reglagesDepth";

const depth = () => Number(window.history.state?.[DEPTH]) || 0;

function urlWith(section: string | null) {
  const url = new URL(window.location.href);
  if (section === null) url.searchParams.delete(SETTINGS_PARAM);
  else url.searchParams.set(SETTINGS_PARAM, section);
  return url;
}

/** Sans rubrique : la liste sur téléphone, « Général » sur ordinateur. */
export function openSettings(section: SectionId | "" = "") {
  window.history.pushState({ [DEPTH]: depth() + 1 }, "", urlWith(section));
}

/** Change de rubrique sans allonger l'historique. */
export function switchSettings(section: SectionId | "") {
  window.history.replaceState({ [DEPTH]: depth() }, "", urlWith(section));
}

/** Revient à la liste des rubriques (téléphone). */
export function backToSections() {
  if (depth() > 1) window.history.back();
  else switchSettings("");
}

export function closeSettings() {
  const steps = depth();
  if (steps) window.history.go(-steps);
  else window.history.replaceState(null, "", urlWith(null));
}

/** Prévient le courrier qu'un compte a changé dans les réglages. */
export const ACCOUNTS_EVENT = "webmail:accounts";
/** Prévient le courrier que des messages ont été déplacés dans les réglages. */
export const MESSAGES_EVENT = "webmail:messages";
/** Demande au courrier ouvert d'afficher un message (`detail` : son identifiant). */
export const OPEN_MESSAGE_EVENT = "webmail:open-message";
