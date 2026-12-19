// Critic scores as Wikipedia reports them. Rotten Tomatoes and Metacritic ban
// collecting from their own sites with scripts. Wikipedia allows it.
export interface Score {
  critics?: number;
  meta?: number;
  rt?: string;
  mc?: string;
  page: string;
}
export const agent = "MovieSeats/1.0 (https://movieseats.app)";

export function readScores(text: string): Omit<Score, "page"> {
  const prose = text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "");
  const value = (...tests: RegExp[]) => {
    for (const test of tests) {
      const found = test.exec(prose);
      if (found && +found[1] <= 100) return +found[1];
    }
  };
  const critics = value(
    /\{\{\s*Rotten Tomatoes prose\s*\|\s*(\d{1,3})\s*\|/i,
    /Rotten Tomatoes[^%\n]{0,160}?\b(\d{1,3})% (?=[^\n]{0,60}(?:critic|review))/,
  );
  const meta = value(
    /\{\{\s*Metacritic film prose\s*\|\s*(\d{1,3})\s*\|/i,
    /Metacritic[^\n]{0,200}?\b(\d{1,3}) out of 100/,
  );
  const slug = (...tests: RegExp[]) => {
    for (const test of tests) {
      const found = test.exec(text)?.[1];
      if (found) return found;
    }
  };
  return {
    critics,
    meta,
    rt: slug(/rottentomatoes\.com\/m\/([\w-]+)/, /\{\{\s*Cite Rotten Tomatoes[^}]*\|\s*id\s*=\s*([\w-]+)/i, /\{\{\s*Rotten Tomatoes\s*\|\s*([\w-]+)/i),
    mc: slug(/metacritic\.com\/movie\/([\w-]+)/, /\{\{\s*Cite Metacritic[^}]*\|\s*id\s*=\s*([\w-]+)/i),
  };
}

// Titles are shared by older films, albums and people, so a page counts only
// if it describes a film from the right year.
export function isFilm(text: string, years: number[]) {
  const dates = /\{\{\s*Film date\s*\|([^\n]*)/i.exec(text)?.[1] ?? "";
  return /\{\{\s*Infobox film/i.test(text) && years.some((y) => dates.includes(String(y)));
}

interface Page { title: string; missing?: boolean; revisions?: { slots: { main: { content: string } } }[] }
interface Answer {
  query?: { pages: Page[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] };
}
export async function wikipediaScores(titles: string[], year: number) {
  const films = titles.map((title) => {
    const own = /\((\d{4})\)$/.exec(title)?.[1];
    const name = title.replace(/ \(\d{4}\)$/, "").replace(/^Disney's /, "");
    const years = own ? [+own] : [year, year - 1];
    return { title, years, names: [`${name} (${years[0]} film)`, `${name} (film)`, name] };
  });
  const out: Record<string, Score> = {};
  for (let i = 0; i < films.length; i += 8) {
    const some = films.slice(i, i + 8);
    const query = new URLSearchParams({
      action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1",
      format: "json", formatversion: "2", titles: some.flatMap((f) => f.names).join("|"),
    });
    const res = await fetch("https://en.wikipedia.org/w/api.php?" + query, {
      headers: { "User-Agent": agent },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw Error("Wikipedia answered " + res.status);
    const { query: found } = await res.json<Answer>();
    const pages = new Map(found?.pages.map((p) => [p.title, p]));
    const moved = new Map([...(found?.normalized ?? []), ...(found?.redirects ?? [])].map((r) => [r.from, r.to]));
    const follow = (name: string) => {
      for (let n = 0; n < 3 && moved.has(name); n++) name = moved.get(name)!;
      return name;
    };
    for (const film of some)
      for (const name of film.names) {
        const page = pages.get(follow(name));
        const text = page?.revisions?.[0]?.slots.main.content;
        if (!page || !text || !isFilm(text, film.years)) continue;
        const score = readScores(text);
        if (score.critics != null || score.meta != null) out[film.title] = { ...score, page: page.title };
        break;
      }
  }
  return out;
}
