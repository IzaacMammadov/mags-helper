# MagsHelper

An unofficial tool to assist judicial office holders, legal advisers and advocates in the
Magistrates' Court in England and Wales. Its first tool is for sentencing adults, from the
charges to the pronouncement.

Nothing entered leaves the reader's device.

## Stack

- **Page:** React, TypeScript and Vite, in `frontend/`.
- **Data:** Python scripts in `backend/` write what the page looks up into
  `frontend/public/data/`. The page loads those files whole and looks everything up in
  the browser, so nothing entered is sent anywhere. Keep it that way: a request for one
  guideline, or one postcode area, says what is being looked up.

## Running it

```bash
./run.sh
```

Then open **http://localhost:5173**. Ctrl+C stops it.

Node.js and the Python packages come from `shell.nix` (NixOS); `run.sh` enters it
by itself.

## Hosting it

The site is at **https://magshelper.co.uk**, on a server of its own running NixOS. Everything
about the server is in `server/`:

| File | What it does |
|---|---|
| `configuration.nix` | The web server, HTTPS, firewall, who can log in, and the nightly jobs |
| `disk.nix`, `flake.nix` | How its disk is laid out, and which NixOS it runs |
| `build.sh`, `publish.sh` | What the server does each night: builds what is on GitHub and publishes it |
| `take_data.py` | Settles which data is used when a new version comes: the server's own, or what came |
| `note.sh` | Leaves how each of those jobs ended for the morning's email |
| `deploy.sh` | Publishes the site as it is in this folder at once, without waiting for the night |

Each night, at 3.45, the server publishes whatever is new on the `main` branch here. What
does not build is not published, and the site stays as it was. It then brings everything the site
looks up and rests on up to date, as below, and itself with the latest NixOS. At 6.30 it emails
what happened. No visit is written down.

The email goes to the address in `/etc/magshelper/mail-to`, by the mail server in
`/etc/magshelper/mail-server`, which has one line, `<server> smtp --starttls`. Both are on the
server only, and nothing is sent until they are there.

## Keeping it up to date

`python3 backend/nightly.py` runs every job that is due, each on its own, and is what the server
runs each night. `python3 backend/daily_email.py --print` shows the email. It begins with whether anything is
wrong and whether there is anything to do, then says what to check, what is coming up and what was updated.

| Job | How often | What it does |
|---|---|---|
| `law.py` | nightly | Compares every provision and Sentencing Council page in `law.json` with how it read before |
| `figures.py` | nightly | Takes the fine bands and assumed incomes from those, and says when a fine level, the surcharge or a custody limit has changed |
| `build_data.py` | nightly | The offences, the guidelines, and which offence has which |
| `lists.py` | nightly; courts monthly | Bank holidays, the police stations whose force lets a program read them, and which Crown Courts there are |
| `areas.py` | monthly | Postcodes, health bodies, council areas and social services authorities |

What cannot be read, or comes back with a good part missing, is left as it was and reported.

What is left for a person:

- **The law has changed.** Correct the site, then run `python3 backend/law.py --accept`, which holds
  the law as it now reads. Until then the email says so each Monday.
- **A surcharge, fine level or custody limit has changed.** A new one is only for offences committed, or
  convictions, from the day it starts, so the site goes on with the old one. Settle how the site is to tell
  which applies, then run `law.py --accept` and `python3 backend/figures.py --take`.
- **A guideline is left as it was** because its new page has lost something. Look at the page. Where it
  is right, run `python3 backend/build_data.py --take <guideline>` here, not on the server, and push what
  it changes. `backend/guidelines_taken.json` is among that, and tells the server to take the same reading.
- **A Crown Court is new or gone.** Correct `frontend/src/crownCourts.ts`.
- **Police opening times in the rest of England and Wales**, whose forces let no program read them. Correct
  `frontend/public/data/stations.json`. The server keeps its own times for the stations it reads itself.
- **A new provision is linked to.** Add it to `backend/law.json` and run `law.py --accept`. The tests say
  when one is missing.

The tests are run with `python3 -m unittest discover -s backend/tests -t backend`.

The site is plain files, so any web host will do: `npm run build` in `frontend/` gives them in
`frontend/dist/`. `run.sh` brings the offences and guidelines here up to date each time it is
started, where that has not been done for 12 hours.

## Layout

```
mags_helper/
├── CJS_Codes.csv          # the CJS Offence Index (Windows-1252 encoded)
├── run.sh                 # start it
├── shell.nix              # Node.js + Python packages for this project (NixOS)
├── backend/
│   ├── main.py            # reads and parses the guidelines
│   ├── nightly.py         # runs every job below that is due
│   ├── law.py             # watches the law in law.json
│   ├── figures.py         # takes the figures the law fixes
│   ├── build_data.py      # writes the offences and guidelines for the page
│   ├── limits.py          # writes what the law fixes for each offence, from limits/
│   ├── notification.py    # writes which sexual offences bring notification, from notification.json
│   ├── check_driving.py   # checks the driving rules against the offences
│   ├── check_guidelines.py # checks every sentence table is read
│   ├── lists.py           # bank holidays, police stations, Crown Courts
│   ├── areas.py           # postcodes, health bodies, council areas, authorities
│   ├── daily_email.py     # says what happened
│   ├── tests/             # the jobs' tests, on saved pages
│   └── requirements.txt   # the Python deps as pinned on the old system (now from shell.nix)
├── server/                # the server the site is on, and how it gets there
└── frontend/
    ├── src/
    │   ├── App.tsx            # header, tabs and the list of cases
    │   ├── tabs/              # a file to each tab
    │   ├── components/        # what the tabs are made of
    │   ├── offences.ts        # the offences and guidelines
    │   ├── offenceSearch.ts   # finding an offence by what is typed
    │   ├── everyday.ts        # what offences are called in court, in order of how common they are
    │   └── index.css          # all of the styling
    └── public/data/           # what the page looks things up in
```

## Sentencing

Below the charges and the prior-order sections, the Sentencing tab works the
sentence through to the pronouncement:

- **Sentence for each offence** — the guideline's own aggravating and mitigating
  factors, the sentence chosen on a ladder and slider carrying the starting point
  and range, the uplift for a racially or religiously aggravated or
  emergency-worker offence, and the reduction for a guilty plea. A suspended sentence
  order, community order or conditional discharge that can be dealt with is dealt with
  here too (Sentencing Act 2020, Sch 16 para 13, Sch 10 para 23, Sch 2 para 5).
- **Custody**, **Community order / requirements**, **Financial orders**,
  **Driving**, **Ancillary orders** — the parts of the sentence that belong to the
  case as a whole.
- **Result** and **Pronouncement** — the pronouncement is assembled from the
  Judicial College wording in the Sentencing Council's pronouncement builder, with
  anything it still needs asked for first.

Where things live:

| File | What it holds |
|---|---|
| `backend/main.py` | Guideline scraper: categorisation, step-two factors, uplift tables, step headings |
| `frontend/src/sentencingLaw.ts` | Statutory citations and limits (checked against legislation.gov.uk, 17 Dec 2026) |
| `frontend/src/sentence.ts` | One offence's sentence: reading starting points and ranges, the ladder, guilty plea arithmetic |
| `frontend/src/caseSentence.ts` | The case as a whole: this court's limits, concurrent/consecutive totals, suspension, surcharge |
| `frontend/src/fines.ts` | The Sentencing Council fine calculator's logic |
| `frontend/src/requirements.ts` | Every community order / suspended sentence order requirement, with its limits |
| `frontend/src/ancillary.ts`, `driving.ts` | Ancillary orders, licence rules |
| `frontend/src/pronouncement.ts` | The pronouncement, and the questions it asks |
| `frontend/src/components/SentencingDetermination.tsx` | Ties the sections together |
| `frontend/src/components/Step.tsx` | The page's layout: a numbered line down the left, one boxed step per section, coloured by part of the hearing |
| `frontend/src/missing.ts`, `components/MissingMarks.tsx` | What is still unanswered, and the red asterisks that mark each on the line |

The statutory figures change (several did in 2026). They are in
`sentencingLaw.ts`, `requirements.ts` and `fines.ts`, each beside the provision it
comes from. Those in `figures.json` are used in place of the ones there. The maximum
for each offence is in `backend/limits/`, and the driving rules in
`frontend/src/drivingRules.json`.

## Data files

| File in `frontend/public/data/` | Written by | What it holds |
|---|---|---|
| `offences.json` | `build_data.py` | Every CJS offence |
| `guidelines.json` | `build_data.py` | Every Sentencing Council guideline, parsed, and which offences have it |
| `notes.json` | `build_data.py` | What the guidelines say of each aggravating and mitigating factor |
| `words.json` | `build_data.py` | The words the Council files each guideline under, for the search |
| `limits.json` | `build_data.py` | What the law fixes for each offence: its maximum, and a minimum where it has one |
| `figures.json` | `figures.py` | Fine levels and bands, assumed incomes, the surcharge and custody limits |
| `bank_holidays.json` | `lists.py` | The bank holidays gov.uk has published |
| `stations.json` | `lists.py` | The police stations and when they are open |
| `areas.json` | `areas.py` | Health bodies, council areas and social services authorities, and which postcodes are in each |
| `postcodes.bin` | `areas.py` | Where every postcode is, laid out as `build_postcodes.py` says |

`backend/main.py` parses the guidelines for `build_data.py`. It can still be run as a
server; the page does not use it.

## Notes

- `CJS_Codes.csv` is replaced by `build_data.py` when a new edition of the index is published;
  `backend/offence_index.json` says which is held. It gives each offence's legislation, class, custodial indicator and so on.
  It gives no sentences: the maximum for each offence is in `backend/limits/`.

## Licence

© 2026 Izaac Mammadov.

The design, text and code are free software: you can redistribute them and/or modify them
under the terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version. The full
text is in [`LICENSE`](LICENSE).

They are distributed in the hope that they will be useful, but WITHOUT ANY WARRANTY; without
even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.

This does not cover the material set out under Sources, which belongs to others and keeps its
own licences.

## Sources

- Sentencing guidelines, and the wording of pronouncements: reproduced from the
  [Sentencing Council](https://sentencingcouncil.org.uk/)'s guidelines and pronouncement
  builder. © Crown copyright. Contains public sector information licensed under the
  [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
- Legislation: legislation.gov.uk.
- Offence codes: reproduced from the Ministry of Justice's
  [CJS Offence Index](https://www.gov.uk/guidance/criminal-justice-system-data-standards-forum-guidance).
  © Crown copyright. Contains public sector information licensed under the Open Government
  Licence v3.0.
- Postcodes, health bodies and social services areas: Office for National Statistics,
  licensed under the Open Government Licence v3.0. Contains OS data © Crown copyright and
  database right 2026. Contains Royal Mail data © Royal Mail copyright and database right
  2026.
- Police stations: the police forces' websites, as at 23 December 2026, and, for some names
  and addresses, © OpenStreetMap contributors (ODbL). `police_stations.csv` gives the source
  of each.
- The logo is drawn from Archivo (SIL Open Font License 1.1).
