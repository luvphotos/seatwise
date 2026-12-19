export const release: (name: string) => string;
export const reviewed: string;
/** Picture, YouTube trailer ID and crop for each big card. */
export const artwork: Map<string, [string, string, string]>;
/** Rotten Tomatoes page, critics, audience, Metacritic page, Metascore. */
export const reviews: Map<string, [string, number, number, string, number]>;
