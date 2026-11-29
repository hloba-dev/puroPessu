/** Worker logins: a short name instead of an e-mail. Shared by the login form and the admin panel. */

export const LOGIN_PATTERN = '[a-z0-9][a-z0-9._\\-]{2,29}';
const LOGIN_RE = new RegExp(`^${LOGIN_PATTERN}$`);

export const normalizeLogin = (value: string) => value.trim().toLowerCase();
export const isValidLogin = (login: string) => LOGIN_RE.test(login);

/**
 * Supabase Auth identifies users by e-mail, so a login is stored as an address on a subdomain that receives
 * no mail. Nothing is ever sent there: the owner sets and resets passwords in the admin panel.
 */
export const staffEmail = (login: string) => `${normalizeLogin(login)}@staff.puropesu.fi`;

export const MIN_PASSWORD = 6;
