export type FolderType =
  | "inbox"
  | "drafts"
  | "sent"
  | "archive"
  | "spam"
  | "trash"
  | "custom";

export interface MailAddress {
  email: string;
  name?: string;
}

export interface MailAttachment {
  filename: string;
  contentType?: string;
  size?: number;
  url?: string;
  /** Index de la pièce jointe dans le message (identifiant stable pour la récupération IMAP). */
  index?: number;
  /** Image intégrée au corps du message (et non jointe par l'expéditeur). */
  inline?: boolean;
}

export interface SignatureSocial {
  /** github | linkedin | twitter | facebook | instagram | website | custom */
  type: string;
  url: string;
  /** Icône personnalisée (image) ; sinon un badge texte est rendu. */
  iconUrl?: string;
}

export interface SignatureData {
  imageUrl?: string;
  name?: string;
  titles?: string[];
  address?: string;
  phone?: string;
  website?: { label?: string; url?: string };
  socials?: SignatureSocial[];
  accentColor?: string;
}

export interface MailAccount {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  signature?: string;
  /** Données structurées de la signature (pour ré-édition via le constructeur). */
  signatureData?: SignatureData | null;
  imapServer: string;
  imapPort: number;
  imapSecure: boolean;
  smtpServer: string;
  smtpPort: number;
  smtpSecure: boolean;
  color?: string;
  icon?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  lastSyncAt?: Date | null;
  quotaUsedMb?: number | null;
  quotaTotalMb?: number | null;
  quotaCheckedAt?: Date | null;
  /** Adresses expéditrices bloquées (futurs e-mails dirigés vers le spam). */
  blockedSenders?: string[];
}

export interface MailFolder {
  id: string;
  userId: string;
  accountId: string;
  parentFolderId: string | null;
  name: string;
  folderType: FolderType;
  systemFolder: boolean;
  sortOrder: number;
  imapPath?: string;
  unreadCount?: number;
  createdAt: Date;
  updatedAt: Date;
}

export type SummaryLength = "short" | "standard" | "detailed";

/** Résumé écrit par l'assistant IA, gardé avec le message. */
export interface MailSummary {
  text: string;
  length: SummaryLength;
  lang: string;
}

export interface MailMessage {
  id: string;
  userId: string;
  accountId: string;
  folderIds: string[];
  primaryFolderId: string;
  messageId: string;
  imapUid?: number;
  from: MailAddress;
  /** Adresse de réponse demandée par l'expéditeur, si différente. */
  replyTo?: MailAddress[];
  to: MailAddress[];
  cc?: MailAddress[];
  bcc?: MailAddress[];
  subject: string;
  snippet?: string;
  summary?: MailSummary;
  contentHtml?: string;
  contentText?: string;
  timestamp: Date;
  read: boolean;
  starred: boolean;
  hasAttachments: boolean;
  attachments?: MailAttachment[];
  flags?: string[];
  /** Message en cours de rédaction stocké dans le dossier Brouillons. */
  isDraft?: boolean;
  /** Brouillon : message auquel il répond / dont il transfère les pièces jointes. */
  replyToMessageId?: string;
  forwardMessageId?: string;
  forwardWhole?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MailFolderNode extends MailFolder {
  children: MailFolderNode[];
  depth: number;
}

export interface CreateMailFolderInput {
  userId: string;
  accountId: string;
  name: string;
  parentFolderId?: string | null;
  folderType?: FolderType;
  systemFolder?: boolean;
  sortOrder?: number;
  imapPath?: string;
}

export interface UpdateMailFolderInput {
  name?: string;
  parentFolderId?: string | null;
  sortOrder?: number;
  unreadCount?: number;
}

export interface ComposeDraft {
  accountId: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  /** Corps HTML. */
  body: string;
  /** Brouillon en cours d'édition (mis à jour, puis supprimé à l'envoi). */
  draftMessageId?: string;
  /** Message auquel on répond (en-têtes de conversation). */
  replyToMessageId?: string;
  /** Message dont les pièces jointes sont reprises à l'envoi. */
  forwardMessageId?: string;
  forwardAttachments?: MailAttachment[];
  /** Vrai : le message transféré est joint en entier (.eml). */
  forwardWhole?: boolean;
  /** Corps déjà signé (brouillon, envoi annulé) : à rouvrir tel quel. */
  keepBody?: boolean;
}

export type ComposePrefill = Partial<ComposeDraft>;
