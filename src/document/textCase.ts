/** THE first-letter capitaliser (cleanup round, fu 889): nine private copies became this one. A leaf module. An empty
 *  string comes back empty (seven of the copies read `s[0]!` and threw on it; no caller passes one today). */
export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
