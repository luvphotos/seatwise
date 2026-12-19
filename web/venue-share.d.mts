export function sharedVenue(search: string): {
  venue: string;
  address: string;
  zip: string;
  day: string;
  show: string | null;
  film: string | null;
  at: string | null;
} | null;
