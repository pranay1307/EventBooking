/**
 * Escapes special regular-expression metacharacters from untrusted user input
 * to prevent ReDoS / invalid regex crashes in MongoDB $regex queries (GC-028).
 */
export const escapeRegex = (str) => {
  if (typeof str !== 'string') return '';
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};
