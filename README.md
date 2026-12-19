# MovieSeats

Finding a showtime is easy. Finding three seats together near the middle without opening a dozen seating charts is the annoying part.

MovieSeats puts those charts side by side. Pick a movie, draw where you'd like to sit, and compare the groups that are still available. Open any map to see the other options for that showing. When you're ready, **Tickets** takes you to Fandango to choose and buy your seats.

## Home

Home lists nearby movies for today, tomorrow, the weekend or the next seven days. Choose a poster to find seats or open a theater to search one location. **Explore** opens the full search. The MovieSeats logo takes you back home. The large pictures at the top feature the three movies with the most showtimes in your area and days, plus up to two other popular ones that have wide artwork. They name the best version of each kind of screen, such as IMAX 70mm and Dolby Cinema. With a ZIP code, that includes screens up to 25 miles away, marked with their distance when they're outside your radius. Use the arrows or swipe to change movies. When you return to the tab after ten minutes, Home loads new listings. The IMAX 70mm box lists nearby showtimes. With none in your area, it shows the nearest theater on the list in [web/imax70.mjs](web/imax70.mjs), however far, with its showtimes. Distances are straight lines, except across Lake Michigan and Long Island Sound, where they follow the way around.

The location button in the top bar takes your current location, a ZIP code and radius, or New York areas. It sets the same location that the filters and AI search use. Until you choose one, Home shows only movies, formats and scores, and **Find seats** asks for it first. **Use my location** sends coordinates rounded to about a block, which OpenStreetMap turns into a ZIP code.

The IMAX 70mm schedule includes only showings labeled IMAX 70mm. Opening Home requests listings, with no seat maps. **View seats** opens that showing's map. Fandango stops sharing the map once a showing sells out, so those say **Sold out**. The Lincoln Square IMAX page shows every seat as taken instead. A missing map means availability is unknown.

[Home](web/home.js) links to official trailers. Its large pictures come from [Disney](https://movies.disney.com/avengers-doomsday) and [Lionsgate](https://hungergames.movie/), plus `web/dune-standoff.webp` for Dune. A movie without wide artwork, or whose picture stops loading, uses its poster. Add artwork and trailers to `artwork` in `web/home.js`. The Rotten Tomatoes and Metacritic scores are a dated snapshot entered by hand, and each links to its source. Update the date alongside them, and check the release year on both pages because older films share some titles. Their names appear as text because Rotten Tomatoes asks sites to request permission before using its logos. Movies without verified scores still appear.

## Theaters

Open **Theaters** to browse by distance from a ZIP code or by name in your selected New York areas. Bookmark a theater to keep it in Favorites on this device. Choose a showtime to see its open seats, or use **Compare seats** to search that theater for the movie.

The [regional directory](web/ny-venues.mjs) adds borough and county labels and source-linked visiting tips. The [auditorium catalog](web/room-catalog.mjs) supplies screen measurements for selected rooms. Lincoln Square's IMAX room has a seat map that scores the view from every seat. Choose a day and time there to see which seats are open. Showtimes on theater pages open the same kind of map. Screen sizes and seat distances are in feet. Choose **Meters** in Settings to change that. Row scores estimate the view at the center of a row. Always check the live layout for a particular screening.

## Run MovieSeats

[MovieSeats.app](https://movieseats.app/) runs on Cloudflare Workers. [worker/index.ts](worker/index.ts) serves the site and routes `/api/assistant` to [worker/assistant.ts](worker/assistant.ts). That file sets the model for Quick search, currently **Claude Sonnet 5.5** (`claude-sonnet-5-5`), and calls Anthropic directly.

### Local development with Cloudflare

Use Node.js 22 or newer. Start from a fresh checkout with

```sh
git clone https://github.com/luvphotos/seatwise.git
cd seatwise
npm ci
npm run dev
```

Open the address printed by Wrangler. Manual search works without an API key. To test chat locally, set `ANTHROPIC_API_KEY` in a private `.dev.vars` file at the repository root and restart Wrangler. The file is ignored by Git. Local chat uses real API credits.

### Optional Python server

Use this version for local seat searches without Cloudflare. Quick search recognizes basic phrases like “AMC, 3 seats, center” in the browser. It has no AI endpoint.

You need Python 3.9 or newer. Python 3.12 with OpenSSL is a good choice. The frontend runs directly in a modern browser, with no JavaScript build step.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 4173
```

Open [localhost:4173](http://127.0.0.1:4173). On Windows, activate the environment with `.venv\Scripts\activate`.

## Public Cloudflare version

The hosted site uses a TypeScript Worker and the same interface, scoring rules and auditorium catalog as the Python version. Each date loads separately. A browser worker processes listings in the background, and six seat maps can load at once. The database of 41 room profiles ships with the app. Personal settings and saved showings stay in the browser for each site address.

Share [https://movieseats.app/](https://movieseats.app/) in Messages. The www address redirects to the same site. The initial HTML contains the preview card so it loads without running a search.

Use **Share** beside a movie to send your applied search. The public preview shows the movie, dates, group size and optional area and seat zone. The highlighted seats illustrate the group size. Opening the link checks availability again. The ZIP and detailed filters stay in the fragment after `#` and are visible to anyone with the full link. Older links without the preview query still open the search with the original homepage card.

Anyone with the link can search and open seat maps without an account. Saved screenings and preferences stay in each browser. Regular searches and seat scoring run without AI.

### Quick search

Use the **Filters / AI** switch above the side panel to change how you search. Each mode keeps its own results, so switching never changes the other. In **AI** mode, try “Find five seats in Manhattan south of CCNY. Two of us want to sit together in the center. The other three can sit anywhere.” Tap a result to inspect the actual seat map. **New chat** starts over, and **History** reopens or deletes past chats. The last 30 are saved in your browser only.

**Claude’s filters** lists what Claude searched for: movie, dates, place, times, formats, theaters to include or leave out, group size and seating rules. The results show only showtimes that fit them. After Claude answers, the site checks the remaining showtimes with the same filters and adds every one that fits. **Stop** ends that early. A group can split into parts, such as 2 and 3, with an area for each. Claude can let either part take the best seats. It fills in while Claude works. Tap a filter to change it, use × to remove it or **Add** for another. The results update without a model call, **Undo** takes a run of edits back, and Claude keeps to your edits in later messages.

While it works, Claude writes short notes on how it read the request and what it is changing, such as switching to a movie that plays in the format you asked for. The notes stay above the answer, and the lookups fold away under **Worked for**. Choose **Stop** to end it early. On a computer, drag the line beside the chat to resize it, or double-click the line to reset it. Quick search results use the same layouts, column slider, heatmap and sorting as a manual search.

Claude Sonnet 5.5 is the filter. The person's words decide, and the manual filters are only background it can ignore. It also gets the loaded movies with their formats, so it can switch movies when the one on screen doesn't fit. Different listings of one movie, such as a 3D fan event, are searched together. It has three tools: `find_showtimes` lists real showtimes for one movie or all of them by place, dates, start time and format; `check_seats` loads the seat maps it asks for and returns suggested groups plus every open seat, row by row; `show_results` returns its picks and a short reply. Claude can take a suggestion or choose its own seats from the map. The app confirms those seats are open and together, and sends a bad pick back to Claude before anything is shown. Open-caption showings stay hidden unless the person turns that setting off or asks for them. The tools run in your browser through the existing seat engine, and the Worker only relays each step to Anthropic with the API key, system prompt and tool list. A message uses up to eight model calls. **Check more showtimes**, **Check all remaining** and **Undo** run locally without a paid model call. The browser checks live availability and scores seats. It keeps up to 32 partial group arrangements at each step, so a complex seating request can miss a possible match. Relative positions use the first group as the reference. Landmark boundaries use approximate geographic centers for CCNY, Times Square and [Dix Hills](https://tigerweb.geo.census.gov/tigerwebmain/Files/acs25/tigerweb_acs25_cdp_ny.html). A Suffolk cutoff at Dix Hills includes theaters at or west of its center in Suffolk and leaves other selected areas unchanged. They do not measure travel time.

Sending a message shares the request, recent chat, search settings and the cards on screen with Claude. While it works, Claude also sees the showtime listings and seat-map summaries its tools return. Conversation and AI search state live in the tab until you clear the chat or reload. The Worker keeps usage counts and a short-lived per-minute hash for rate limiting. It doesn't store messages.

For your own deployment, set the Worker secret with `npx wrangler secret put ANTHROPIC_API_KEY`. Use a dedicated key and keep it out of browser code and source control. The Worker allows 20 model calls per IP per minute, 500 per UTC day and 5,000 per UTC month across the site. Each tool step is one call, so one chat message can use several. Calls count before the provider responds. The Worker uses the official Anthropic SDK with one retry and prompt caching for the system prompt and tools. These are request limits, not a billing guarantee.

Run `npm ci` and `npm run check`, then `npm run dev` to test the Worker locally. Check the custom domain in [wrangler.jsonc](wrangler.jsonc), then deploy from your own computer with `./scripts/deploy.sh`. It runs the checks, deploys, and confirms the live site and Quick search respond. It uses `CLOUDFLARE_API_TOKEN` from the environment or `~/.seatwise-secrets`, or else your `npx wrangler login`. The Worker keeps its original Cloudflare service name so deployments update the existing site.

### The owner's page

`/king` shows visitors, what they look at, AI use and cost, and the automations. It opens with the Worker secret `ADMIN_PASSWORD` and stays shut until that is set:

```bash
npx wrangler secret put ADMIN_PASSWORD
```

Five wrong tries lock that visitor out for 15 minutes. Changing the password signs everyone out. [worker/king.ts](worker/king.ts) handles the lock and [worker/stats.ts](worker/stats.ts) does the counting.

Every night [worker/nightly.ts](worker/nightly.ts) reads critic scores from Wikipedia, checks the big cards' pictures and trailers, and has Claude Haiku 5.5 write a short summary. A score that jumps more than 15 points waits for a second night, since anyone can edit Wikipedia. Popcornmeter isn't on Wikipedia, so it stays in [web/movies.mjs](web/movies.mjs) by hand.

## Try a search

1. Choose **ZIP & radius** for a nearby search or **NY areas** to pick one or more parts of New York. Select individual NYC boroughs, use **All 5 boroughs**, or mix boroughs with places like Nassau and Suffolk. The movie menu updates when you apply your choices.
2. Choose a movie and party size. Tap **Group seating** for more options. Side by side comes first. You can allow two blocks directly behind each other, diagonally nearby, across an aisle or with seats in between. **Advanced limits** sets how far apart they can be and the smallest block size. If sitting apart is fine, choose **Separate seats** to allow any distance within your zone. Row alignment and aisles are estimates from the seat map. Some recliners come in pairs with a small gap between them. Two people always get one pair. Three or more can sit across neighboring pairs, shown as **Side by side in pairs**, but never across an aisle. Select theater chains on **Search**, or use **Choose locations** to pick individual theaters.
3. Pick a preset or use **Draw zones**. Paint Ideal or Acceptable to limit the whole group to those areas. Blank seats are excluded, even if that leaves no matches. If you paint only Avoid, the rest of the auditorium stays eligible.
4. Choose **Find seats**. The first matches appear while other maps load. **Check all remaining** searches the rest of the listings. **Show all** controls how many finished matches appear on the page.
5. Drag **Columns** to fit up to six maps across, depending on the screen width. Collapse the filters for more room. Use the split-view buttons to pick screenings, then open **Compare** in the toolbar.

On a phone, tap **Filters** for a full-screen search. Tap **View** to change layouts, fit two maps across, or turn on the heatmap. Open a map and choose **Zoom in** to pan around the selected seats.

Open **Preferences** to set your search dates (any range, or **All** for every date Fandango lists, however far ahead). If Friday and Saturday both work but Saturday afternoon is ideal, search both dates and pick Saturday on the calendar. Enter your preferred start-time window and choose any formats you like. Shows that match the most preferences come first.

Use **Only show starts in this window** to require the time range. Under **Theater experience**, choose **Include** and pick the screens and features you want. IMAX and Dolby Cinema are alternatives. Adding recliners requires them with either screen. A gray note lists features already included in every match.

Switch to **Exclude** to rule out any listed feature, even in **Show next best available**. Excluding 3D skips RealD 3D too. Excluding IMAX also skips IMAX with Laser and IMAX 70mm. The number on **Apply** updates as you choose. **Clear all** removes both included and excluded choices when you apply.

For a quieter showing, open **Advanced** and lower the maximum unavailable percentage. A seat can be held or blocked, so that number is only an estimate of how full the room will be.

### How New York areas work

MovieSeats combines nearby listings, checks each theater’s coordinates against the selected areas, and removes duplicate showtimes. The app skips distance scoring and nearest-first sorting in this mode. Missing coordinates, listing limits, or a theater without reserved seating can leave a venue out.

The [Census Bureau boundaries](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1) in `web/ny-areas.geojson` load only for area searches. The file contains New York features in longitude and latitude, simplified to 0.0002 degrees. The menu uses [borough names](https://portal.311.nyc.gov/article/?kanumber=KA-02877) for New York City.

## What the scores mean

| Score | What goes into it |
| --- | --- |
| Seat | Screen width in your field of view, vertical angle and distance from the center line when a room model matches. Otherwise, distance from the center line and your ideal row (default 62% back). For a group, we average the individual scores. |
| Room | A starting value of 50, plus points for listed features such as premium formats, recliners, laser projection and sound. |
| Match | Your weighted mix of seat position, room features, available space, travel distance and preferences. A split group gets a small penalty based on the gap between blocks. |

The room score can't tell you whether a recliner is worn out or a screen has a bad sightline. Missing features get no bonus. Use the heatmap to see how the estimate changes across the room.

### Reading a seat map

In the default previews, light gray seats are available, dark gray seats are unavailable and white seats mark your recommended group. Turn on the heatmap to compare seat quality across showings.

Open a showing to see **Availability**. Light blue seats are available. A movie emblem or a gray × means unavailable. A white outline marks your recommended group. Wheelchair and companion symbols have a dark blue background when available and a dark gray background when unavailable. Hover or tap a seat to see its number and status.

Choose **Seat quality** to see estimated scores. Green is excellent (85–100), lime is good (70–84), amber is fair (55–69) and coral is poor (below 55).

The app draws these symbols locally. To add artwork for a release, update the title rules and drawing functions in `web/seat-icons.mjs`. The seat feed determines availability independently of the artwork.

### Detailed view: the Lincoln Square IMAX

Auditorium 13 at AMC Lincoln Square (IMAX 70mm) has a custom seat map. Each of its 520 seats gets its own distance, screen width in degrees, angle up to the top of the picture and angle off center. **Seat quality** can show the overall score, **Screen size**, **Neck comfort** or **Centered**. Taken seats are faded instead of gray, because these showings often sell out.

| Input | Where it comes from |
| --- | --- |
| Seats and rows | The live seat chart: 13 rows, A to M. |
| Screen, 101 × 75.6 ft | Published by [PremiumCinemaIQ](https://premiumcinemaiq.com/venue/amc-lincoln-square-nyc), which traces it to one original source. A full IMAX 70mm picture (1.43:1) is 21.5 m tall at that width. |
| Row distance and height | A straight-line fit, within 0.35 m, to [Seat Viewpoint's model](https://seatvp.com/cinemas/amc-lincoln-square-13/imax). |
| Seat spacing | The chart's own proportions. They give 22.5 in between seats, a normal width. |
| Score limits | [IMAX design rules](https://lfexaminer.com/2009/05/what-is-immersive/) (a picture at least 60° wide) and [SMPTE EG 18-1994](https://pub.smpte.org/doc/eg18/19940325-pub/eg0018-1994_withdrawn2003.pdf) (discomfort beyond 35° up or 15° to the side). SMPTE withdrew that guideline in 2003. How fast scores fall is our own choice. |

Seat Viewpoint's model has 12 rows and skips row I. We carried its spacing on to 13 rows, so rows I to M could be off by about one row. Nobody has measured the room for us. The math treats the screen as flat and leaves out railings. If the live chart changes, the room goes back to **Layout estimate**.

### Auditorium coverage

The [local catalog](web/room-catalog.mjs) includes 451 rows across all 13 auditoriums at [AMC Lincoln Square](https://seatvp.com/cinemas/amc-lincoln-square-13) and all 25 at [AMC Empire](https://seatvp.com/cinemas/amc-empire-25). Open **Modeled view** on a seat map for the room's source. Except in the IMAX room above, each row has an estimated distance, horizontal viewing angle and vertical tilt at its center. These are third-party models. We haven't measured the rooms or collected audience ratings.

MovieSeats favors a horizontal angle near 50° (60° for IMAX) and little vertical tilt. It adjusts each seat's score based on its position across the chart. The viewing angles shown are for the center of the row. We don't know the exact view from a side seat or whether a railing blocks the screen.

We check the venue, room number, ordered row labels and seat count before using a model. Empire rooms 1 and 3 have documented alternate counts of 303 and 99 seats. The map flags these differences. The live chart always determines which seats are available.

The IMAX profiles for [Farmingdale](https://premiumcinemaiq.com/venue/ua-farmingdale-stadium-10-and-imax-farmingdale), [Westbury](https://premiumcinemaiq.com/venue/ua-westbury-stadium-12-and-imax-westbury) and [Stony Brook](https://premiumcinemaiq.com/venue/amc-stony-brook-17-and-imax-stony-brook) have screen sizes and capacities only. They use **Layout estimate**, as do unmatched charts.

The app loads the catalog into a separate IndexedDB store on first use or upgrade. If browser storage is unavailable, it uses the bundled records in memory. For layout estimates, set **Ideal row** to adjust scoring for this room. **Auto** restores the layout estimate. Opening a map stores a small auditorium profile in this browser’s IndexedDB with the theater, room identifier when available, layout fingerprint, row labels, relative depths, seat counts and ideal row. It excludes booking status and movie history. When a room identifier is missing, identical layouts at the same venue share a preference.

## Data and privacy

- The public site counts visits, searches, theaters, formats and ticket clicks, with the visitor's state or country and whether they use a phone. It stores totals only: no names, IP addresses, exact locations, messages or visitor IDs. Each browser remembers the day it last came by and reports only whether this is its first visit that day, week or month. Claude Haiku sorts the first message of an AI request into a topic, and only the topic is kept. Totals are deleted after 400 days.
- Both backends request US showtimes and maps from Fandango's website endpoints. They can change, and some screenings don't have a usable map. MovieSeats is independent of Fandango. Check the provider's terms before running a public service.
- Listings are cached on the server for five minutes and seat maps for 45 seconds. The browser keeps checked maps on screen until you search or refresh. Open a map to see when it was checked. Refresh requests fresh maps in batches. Nothing is held or purchased here.
- ZIP lookup uses Zippopotam.us. The optional location button uses OpenStreetMap's Nominatim to find a ZIP. Distances are from the ZIP center. The browser saves your filters, custom zones, display settings and bookmarked screenings locally. Reloading fetches current listings and seat maps. Expired dates roll forward to today, and only choices that still apply to the movie and theaters are restored. **Reset** clears the search filters while keeping your ZIP, movie, bookmarks and display settings.

## Working on the code

- [worker/build.mjs](worker/build.mjs) bundles the hosted interface into `dist/`. Wrangler runs it before development and deployment.
- [web/chat.js](web/chat.js) manages the conversation. [web/agent-session.js](web/agent-session.js) keeps the chat search separate from manual results. [web/seat-agent.mjs](web/seat-agent.mjs) verifies locations and seat arrangements.
- [app.py](app.py) serves the optional Python version and streams completed maps as they arrive.
- [cinema/](cinema/) handles location lookup, listings, map coordinates and seat adjacency.
- [web/ranking.mjs](web/ranking.mjs) scores the groups. [web/maps.js](web/maps.js) draws them using the supplied seat coordinates and, when present, the original background in the expanded view.
- [web/main.js](web/main.js) connects the filters, results and saved screenings.

Run the offline tests with Python and Node.js 22 or newer.

```sh
python -m unittest discover -s tests -v
npm run check
```

## Credits

The modules in `cinema/` adapt [Ivan Grebe's Movie Seat Finder](https://github.com/ivan-grebe/movieseatfinder/tree/cff3ecb9de4f650037400d8f4ef8f11c97a22fab/src). Its approach to matching neighboring seats and preserving auditorium geometry gave this project a starting point. See the [original MIT license](LICENSE-MovieSeatFinder).

Interface icons come from [Lucide](https://lucide.dev/). Their [license](LICENSE-Lucide) is included.
