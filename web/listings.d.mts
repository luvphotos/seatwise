export interface Listing { movieTitle: string; name: string }
export function listings(data: unknown, place: unknown, radius: number, date: string): Listing[];
