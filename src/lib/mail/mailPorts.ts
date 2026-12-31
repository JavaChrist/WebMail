/**
 * Les ports standard imposent leur mode de chiffrement : 465 et 993 chiffrent
 * dès la connexion, 25, 587 et 143 passent par STARTTLS. Sur ces ports, une
 * case SSL mal réglée ne doit pas empêcher la connexion ; ailleurs, elle décide.
 */
export function directTls(port: number, chosen: boolean): boolean {
  if (port === 465 || port === 993) return true;
  if (port === 25 || port === 587 || port === 143) return false;
  return chosen;
}
