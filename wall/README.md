# Family wall

The kitchen wall: chores, to do, bills, calendar, food and stickers. Plain HTML, CSS and JavaScript with a small Node server. No packages, no build step.

- `public/` the page
- `server/` saves the data, fetches the weather, keeps every open screen in step
- `scripts/install.sh` one-time setup on the home server
- `scripts/update.sh` runs every two minutes and picks up new versions from `main`. If a version won't start, it goes back to the last good one.

**Sending it over SSH instead of GitHub:** `scripts/arrive.sh` swaps in a copy sent to `~/wall-new` and swaps back if it won't start.

**Your data** is in `~/family-wall-data` on the server, not in this repo. It holds the current file, 60 days of daily backups, and a record of every change.

**Try it on a computer:** `node server/index.js`, then open http://localhost:8090. **Tests:** `node --test`.

**Going back a version:** revert the change on `main`. The server picks it up like any other update.

**PIN:** each screen asks once, then stays signed in for a year. Set or change it with `scripts/pin.sh`; changing it signs every screen out. The wall uses plain HTTP, so don't forward port 8090 on the router.

**Home Assistant:** `scripts/home-assistant.sh` installs it beside the wall, on port 8123. Its files are in `~/home-assistant`.

**Home Assistant key:** `scripts/home-key.sh` connects the wall. The key is kept in `~/family-wall-data/home-assistant.json`, readable only by you, and never sent to a screen. `server/ha.js` lists everything a screen may do with it.

**Cameras:** `scripts/cameras.sh` runs [ha-eufy-sdk-bridge](https://github.com/mega-yfue/ha-eufy-sdk-bridge) beside the wall, with no open ports. The second eufy account's details are in `~/eufy-cameras/account`, readable only by you. The Smart Hub tab on the right edge has the vacuum and plays every shared camera at once, up to four. Battery cameras are only woken by that tab, and pause after two minutes. Closing the tab, or the screen resting, stops them all. `public/frames.js` reads the video frame by frame, so a stuck picture is never shown as live.

**Electricity:** shown on House Data. `scripts/powershop.sh` saves a Powershop sign-in to `~/family-wall-data/powershop.json`. `server/power.js` reads the usage page every three hours. This is unofficial, so a change to their page can break it.

Weather by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Icons by [Lucide](https://lucide.dev/) (ISC). Most grocery pictures by [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT).

**Recently played:** the covers in the Music pop-up come from Spotify's own history, through Home Assistant, one for each cover. Tapping one plays that song. On Sonos, the covers after it follow.

**Radio:** when a song or a Sonos line-up runs out, more follow (`more`, `keep` and `skip` in `server/music.js`): songs by the same artist from Spotify's search, with lately played ones mixed in. Spotify closed its own similar songs to small apps. Without the Spotify ID and secret, only the lately played ones follow. On Spotify's own speakers one song is queued 12 seconds before the end, as that queue can't be emptied. Playlists on those speakers, and music started from a phone, are left to Spotify.

**Last played:** the player with Millie shows the song on now, or the last one heard. It's kept with its cover in `last-song.json` in the data folder, so play can start it again.

**Everywhere:** with two or more Sonos speakers, the Everywhere button groups them all. Tapping one speaker takes the music back to just that one. Alexa's own "Everywhere" in Spotify's list is hidden, as it leaves the Sonos speakers out. Sonos plays Spotify with its own sign-in, so Spotify has to be added in the Sonos app too. The wall says so if it isn't.

**Music:** Once music is connected, a small player with Millie in headphones (`#mw`) sits at the bottom right of the dashboard and the screensaver. `server/music.js` plays Spotify through Home Assistant's Spotify and Sonos integrations. `scripts/speaker.sh` makes the kitchen screen a Spotify speaker with Spotify's own player, [Soloist](https://developer.spotify.com/documentation/soloist), as the user service `family-speaker`. Each build stops working after 90 days, so a weekly timer fetches the newest one.

**Phone:** `public/phone.*` is the iPhone view: Add, Today and Lists. Phones get it at the usual address, `/phone` always shows it, and `/?wall` shows the whole wall. It saves the same records through the same `/api/changes`. In Safari, tap Share, then Add to Home Screen.

**iPhone calendars:** `scripts/calendar.sh` connects Steven's iCloud calendars, which are the ones shared with Tamara, with an app-specific password kept in `~/family-wall-data/calendar.json` and never sent to a screen. `server/calendar.js` checks iCloud every minute and sends the wall's changes back within a few seconds. If both sides change the same event, the iPhone wins. Only Remove on the wall or phone app deletes from iCloud. Events with guests and look-only calendars can't be changed from the wall. Calendar files are read and written with [ical.js](https://github.com/kewisch/ical.js) (MPL 2.0, in `server/vendor`).

**House Data:** the button on the bottom row opens electricity, network, server, Plex and connections on one page. Tap devices or apps there for the full list. Test now (`server/nettest.js`) times the router and the internet from the server, then downloads and uploads with Cloudflare's public speed test for a few seconds. Plex shows who is watching, what, and whether it's playing or paused. Settings, the lower tab on the right edge, has only things to press. The network, app and Plex numbers come from `monitor/monitor.py`, a small read-only user service (`family-monitor`, set up by `scripts/monitor.sh`) that runs on the server and writes `stats.json` into the data folder. The wall's container never gets Docker access or the Plex key. Device names are kept in `devices.json`. Test it with `python3 test/monitor_test.py`.

**Bills:** nothing to tick. Each shows the day it's next due and rolls on by itself, monthly or every 3 months (`public/bills.js`). Tap one to change its date.

**Taps that can’t go wrong:** `public/steady.js` keeps a ticked row in its place for 2 seconds on the wall and the phone, and ignores a second tap on it straight away. It also decides whether an aircon, TV or vacuum did what it was asked: the button says “Turning on…”, then the wall says so if nothing happened after 12 seconds (20 for a TV). If the server won’t keep an event, the form comes back with what was typed.

**Times for to-dos:** the calendar button on To do suggests a free time for each one. `public/times.js` looks for gaps in the calendar over the next two weeks: 5 pm to 8:30 pm on weekdays, 9 am to 6 pm at weekends, and 9 am to 5 pm on weekdays for calls and appointments, skipping public holidays. It never uses the internet. All-day events such as trips block the whole day, but birthdays, due dates and public holidays don't. Nothing is added until someone taps Add.

**Workouts:** Workouts opens on a card for each person (Tamara, Steven and Ivy). The phone remembers who was picked, the wall asks each time. Tamara's records have no name in them; the others' have it in front of the key, such as `wl/steven-<date>`, and `mine` in `public/workouts.js` gives one person's view. Steven and Ivy start with an empty week and pick from the same sessions, which each can change without touching anyone else's. `public/workouts.js` holds the sessions, Tamara's usual week and all the rules, for the wall (Workouts button beside Millie), the phone (Workouts tab) and `server/rules.js`. Gym sessions come in phases (warm-up, strength, cable circuit, dumbbell superset, abs, and a finisher in the long version). Moves come from `POOL` and take turns by the week: strength every 4 weeks, circuits every 2. Weekdays from `WORK` are 45 minutes at most. `aim` works out the next weight from the reps done last time. Records only exist once something is changed: `wo/` a changed session, `ww/` the usual weekday, `wp/` one day, `wl/` what was done, lifted, swapped and skipped, `wb/` weight and ticks, `wm/` measurements. The Sunday plan's exercise days for Tamara set `wp/`. Send to phone sets `m/wsent`, which shows a dot and a card on the phone. Weights and measurements show only on the phone, on that person's page.

**Chores:** `public/chores.js` has the rules for the wall and the phone. Each week, weekly chores and any fortnightly ones that are due keep the weekday they had last. They can be dragged (or tapped) onto another day on the plan page, where any without a day wait in a tray. The card shows today's, what slipped from earlier in the week, a dot for each chore on each day, and the monthly ones as "January Non-negotiables" with a percentage. Fortnightly ones skip the week after they're done. `rt/<id>` is the chore with its person and its ticks this month (cleared on the 1st). `cp/<id>` is the day it was last done (`l`) up to 3 days it was given (`p`), and the week it was taken off its day on purpose (`n`). They are apart so an older version of the wall can still save chores.

**Doorbell:** when someone presses it, the screen wakes with the doorbell's picture and rests again a minute later if nobody touches it. If a page is open, a line says someone's at the door instead. `server/cams.js` keeps the time of the press (`rang`), because the camera reports movement straight after.

**Night:** from 9 pm to 6 am the wall wears the dark look whatever the theme is, unless Dark after 9 pm is off in Settings (`m/night`).

**Colours that mean something:** green adds and finishes, yellow is today, red is only for removing and problems. People have the same colours on the wall and the phone.

**House on the phone:** Today has a House card with the aircons, TVs and vacuum. It uses `/api/home` and `steady.js`, like the Smart Hub. What Home Assistant does by itself is in `home-assistant/config/automations.yaml`.

**Our week:** the button on the Chores card, or a tap on Tomorrow in Next up, opens one page with Steven's and Tamara's workouts and everyone's chores, day by day. It shows what's planned, never who missed what. When a workout is changed for what's left of this week, or for tomorrow, `wp/<date>` keeps what it was (`was`), so the page, Tomorrow in Next up and Tomorrow on the phone's Today page can say so. Filling in an empty day, the Sunday plan and later weeks don't count as changes. Changing a workout doesn't change a calendar entry the Sunday plan made. A run is stored as `{w: 'active', run: 1}`, so an older version of the wall still understands it. Twice a week is two weekly chores with the same name, each with its own day and tick. The Sunday plan ends with "Happy with the week?", and `m/happy` keeps who tapped it, such as `2027-01-04:st`.

**Sunday plan:** the Plan tab in the phone app asks 7 questions (dinners, lunches, groceries, something fun, date, exercise, chores) and Finish puts the answers on the wall. `public/plan.js` turns answers into records; `public/phone.js` has the screens. Answers wait on the phone until Finish. On Sundays the app opens on the plan and the wall shows a nudge until that week is done (`m/plan`). Lunches are `lu/<date>`. Planned events have ids starting pf- (fun), pd- (date), pxs- and pxt- (exercise), so going through the plan again changes them instead of doubling up.

**Made stickers:** Stickers, then someone’s own tab, opens the creator. `public/maker.js` holds the hair, clothes, hats and activities. A made sticker is one word, `mk-<activity>-<picks>`, kept in `mk/` and used as the sticker’s name on the wall. To add an activity, add it to `ACT` and `SORT`. Keep old letters and numbers meaning the same thing, or saved stickers change.

**Surprise stickers:** three a day, dealt from the date by `public/surprise.js`, so nothing is saved. They only sit on bare paper or fridge and hop away when something needs the space. Moving or resizing one keeps it as an ordinary sticker; `m/sup` remembers which of today's were deleted or kept.

**Month:** every day is its own tile, and event names shrink a little before they're ever cut. Tapping a day opens it over the calendar (`#under` holds the month behind it), and closing, saving or removing goes back to the same month.

**Month plan:** on the last Sunday before a new month the Plan tab starts with the month: tap days on the calendar, say what it is, check, then on to the week. New events have ids starting mo- and are saved in Steven and Tamara's calendar, so they sync to the iPhone. `m/month` is the last month planned. Rules are in `public/plan.js` (`finishMonth`).

**Groceries:** the + on the shopping list opens pictures to tap, on the wall and in the phone's Lists and Sunday plan. `public/groceries.js` has the pictures, aisles and starting usuals. The server counts what goes on the list, in `sc/` records, and the usuals reorder themselves from that.

**Talk:** the Talk tab shows only while a microphone is plugged in. The green tab on the right edge listens until you stop speaking, then plays a song or adds to To do or Shopping. `ears/` is a small container (`family-ears`, no open ports, set up by `scripts/voice.sh`) that turns the sound into words with Whisper small.en. The sound and words are never saved. `server/voice.js` has the phrases it knows, and searches Spotify with the ID and secret saved by `scripts/spotify-key.sh` in `spotify.json`, because Home Assistant can't search by song name. Browsers only allow the microphone at `localhost`, so the tab only shows on the kitchen screen. It needs a USB microphone.

**Brightness:** in Settings, 20% to 100%, saved as `m/bri`. The screensaver has its own level: 100%, or 40% from 8 pm to 6 am. `monitor/screen.py` (user service `family-screen`, set up by `scripts/screen.sh`) sets it on the server's own screen. It uses the screen's backlight through `ddcutil` when that works, and dims the picture with `xrandr` when it doesn't. Test it with `python3 test/screen_test.py`.

**Volume:** `vset` in `public/wall.js` moves the slider at once, sends one change at a time, and always finishes on the newest value.

**Changing speaker:** while music plays, tapping another speaker takes the song there from the same spot (`carry` in `server/music.js`). If the new speaker won't start, the old one plays on.

**Song search:** the search bar at the top of Music looks up songs as you type (`/api/music/find`), with the same Spotify ID and secret as Talk. It works on any computer that has the wall open.

**Send to phone:** the button on the shopping list and Workouts, on the wall and the phone, asks for Steven's or Tamara's phone and sends an alert through the Home Assistant app. `server/phones.js` writes the words. It finds each phone from the person it's signed in as in Home Assistant; if it picks the wrong one, put the right name in `phones.json` in the data folder, such as `{"tamara":"mobile_app_iphone_2"}`. Alerts go through Google and Apple, and workouts never include weights.
