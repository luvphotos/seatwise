# Seatwise

Finding a showtime is easy. Finding three seats together near the middle without opening a dozen seating charts is the annoying part.

Seatwise puts those charts side by side. Pick a movie, draw where you'd like to sit, and compare the groups that are still available. Open any map to see the other options for that showing. When you're ready, **Tickets** takes you to Fandango to choose and buy your seats.

## Run it locally

You need Python 3.9 or newer. Python 3.12 with OpenSSL is a good choice. The frontend runs directly in a modern browser, with no JavaScript build step.

```sh
git clone https://github.com/luvphotos/seatwise.git
cd seatwise
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 4173
```

Open [localhost:4173](http://127.0.0.1:4173). On Windows, activate the environment with `.venv\Scripts\activate`.

## Try a search

1. Change the example ZIP code (10001) to yours. Pick a radius. The movie menu updates from nearby reserved-seat listings.
2. Choose a movie and party size. Select theater chains on **Search**, or use **Choose locations** to pick individual theaters.
3. Pick a preset or use **Draw zones**. Paint Ideal or Acceptable to limit the whole group to those areas. Blank seats are excluded, even if that leaves no matches. If you paint only Avoid, the rest of the auditorium stays eligible.
4. Choose **Find seats**. The first matches appear while other maps load. **Check all remaining** searches the rest of the listings. **Show all** controls how many finished matches appear on the page.
5. Drag **Columns** to fit up to six maps across, depending on the screen width. Collapse the filters for more room. Use the split-view buttons to pick screenings, then open **Compare** in the toolbar.

Open **Priorities** to set your search dates (up to 14 days). If Friday and Saturday both work but Saturday afternoon is ideal, search both dates and pick Saturday on the calendar. Enter your preferred start-time window and choose any formats you like. Shows that match the most preferences come first.

Use **Only show starts in this window** to require the time range. Formats filter results by default. Pick Dolby Cinema alone to include Dolby screenings with or without Infinity Vision certification. Enable **Include other formats as backups** to keep alternatives. Selecting Infinity Vision and RPX matches either one. A screening with both labels appears once and gets the same format credit as a screening with one. IMAX includes IMAX with Laser and IMAX 70mm.

For a quieter showing, open **Advanced** and lower the maximum unavailable percentage. A seat can be held or blocked, so that number is only an estimate of how full the room will be.

## What the scores mean

| Score | What goes into it |
| --- | --- |
| Seat | Distance from the center line and a target about 62% of the way back. For a group, we average the individual scores. |
| Room | A starting value of 50, plus points for listed features such as premium formats, recliners, laser projection and sound. |
| Match | Your weighted mix of seat position, room features, available space, travel distance and preferences. |

The room score can't tell you whether a recliner is worn out or a screen has a bad sightline. Missing features get no bonus. The seat score uses relative positions within the chart, so it doesn't know the physical viewing angle. Use the heatmap to see how the estimate changes across the room.

## Data and privacy

- The Python server requests US showtimes and maps from Fandango's website endpoints. They can change, and some screenings don't have a usable map. Seatwise is independent of Fandango. Check the provider's terms before running a public service.
- Listings are cached on the server for five minutes and seat maps for 45 seconds. The browser keeps checked maps on screen until you search or refresh. Open a map to see when it was checked. Refresh requests fresh maps in batches. Nothing is held or purchased here.
- ZIP lookup uses Zippopotam.us. The optional location button uses OpenStreetMap's Nominatim to find a ZIP. Distances are from the ZIP center. The browser stores your last ZIP, radius, movie, saved screenings and layout settings locally.
- Quick search recognizes simple phrases locally, such as “AMC, 3 seats, center, prefer recliners.” For free-form requests, set `OPENAI_API_KEY` in the server environment before starting it. You can also set `SEATWISE_MODEL`. With a key configured, submitting the quick search box sends that text to OpenAI. Review the filled filters before searching. Keep the server local, especially with a key configured.

## Working on the code

- [app.py](app.py) serves the site and streams completed maps as they arrive.
- [cinema/](cinema/) handles location lookup, listings, map coordinates and seat adjacency.
- [web/ranking.mjs](web/ranking.mjs) scores the groups. [web/maps.js](web/maps.js) draws them using the supplied seat coordinates and, when present, the original background in the expanded view.
- [web/main.js](web/main.js) connects the filters, results and saved screenings.

Run the offline tests with Python and Node.js 22 or newer.

```sh
python -m unittest discover -s tests -v
node --test tests/*.mjs
```

## Credits

The modules in `cinema/` adapt [Ivan Grebe's Movie Seat Finder](https://github.com/ivan-grebe/movieseatfinder/tree/cff3ecb9de4f650037400d8f4ef8f11c97a22fab/src). Its approach to matching neighboring seats and preserving auditorium geometry gave this project a starting point. See the [original MIT license](LICENSE-MovieSeatFinder).

Interface icons come from [Lucide](https://lucide.dev/). Their [license](LICENSE-Lucide) is included.
