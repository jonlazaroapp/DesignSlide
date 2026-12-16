# DesignSlide tests

Browser tests that open the app in Chromium and click through it like a person would.
They start their own small web server, and they mock the Bible APIs and Claude,
so you need no API keys and no internet once everything is installed.

## Run them

You need [Node.js](https://nodejs.org) 20 or newer. From this `tests` folder:

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm test
```

The first two commands are only needed once per computer. A full run takes about a minute.
To run one file, use `node --test emphasis.test.js`. If you already have Chromium somewhere,
point at it with `CHROMIUM_PATH=/path/to/chromium npm test` and skip the second command.

## What they check

| File | Checks |
|---|---|
| `translations.test.js` | NIV, NLT and ESV with keys: bad-key message with no retry loop, previews, a passage across chapters, the copyright notice on the last slide, FUMS reporting; keyed translations hidden inside Claude; a reference typed while a translation loads is kept |
| `dashboard.test.js` | Presentations dashboard: decks kept and listed newest first, the open one marked, recent edits name the slide and reopen it there, a new draft makes a new presentation while Add to this one appends, the app starts on the dashboard with two or more, duplicate, delete, blank; a deck saved before the dashboard existed is not duplicated on every load; the app starts on the dashboard (empty state on a first visit) with About and Credits sections, the logo links to `#presentations`, and Back returns to the editor |
| `emphasis.test.js` | Marks Claude suggests (underline, highlight, circle); adding and removing marks from the Emphasis popover; PowerPoint and HTML export; circles loop in the exported player; all eight styles render and export |
| `study.test.js` | Study questions: on by default for Bible study and before the prayer, three slides, one each for Observe, Understand, Apply, with leader hints; off for a Message unless ticked; Spanish labels; Claude's questions sorted, capped at three and tied to verses |
| `topics.test.js` | Find by topic: every built-in suggestion is a real passage; the OpenBible topic index ranks verses with their text, covers everyday topics, follows a Spanish translation; word search in the verses; picking fills the passage and topic and drafts from it; Claude's suggestions are checked, de-duplicated and get only the topic; + context widens a verse; Nave's Topical Bible on request; Spanish titles and reasons |
| `extras.test.js` | Message series keep their look and name the title slide; ChatGPT with the user's key (mocked) and copy-and-paste with any AI; ESV text is never offered to an AI; social media pictures in four sizes; the handout with fill-in blanks and answers |
| `backup.test.js` | Back up all and one presentation; the last-backup reminder; opening a backup in a fresh browser restores every slide, a second time adds nothing, a changed presentation is kept and the backup comes in as a "(restored)" copy; an exported .html opens too; other files are refused; the menu bar: File, Edit, Insert, Slide and Present, Save to this computer and Ctrl+S, new slide, insert, duplicate and undo, and keyboard use |
| `presenter.test.js` | Presenter view opens the audience window on the current slide; next slide, notes and their size; keys move both windows; black screen; the presenter follows clicks on the audience window; timer pause; End closes the audience window and returns to that slide; with pop-ups blocked it is a rehearsal; the ordinary Present still works |
| `seasons.test.js` | Seasons and occasions: a row of seasonal colours in the dialog, a seasonal colour brings its background to the title slide, all eleven render in the Background tab under their own heading and export to PowerPoint, Match the passage picks Baptism for Matthew 3 |
| `verse.test.js` | Share a verse: the verse and reference fill in, all five sizes, a picture download, edited words and the copied caption, settings remembered, a Reel recorded as a video; it opens from the dashboard, Export menu and Scripture tab |
| `photos.test.js` | Photos tab: ideas and typed search call Openverse with safe licences, a photo becomes a darkened background with a CC BY credit line and its source in the notes, Soften blurs it, a CC0 photo as a picture has no credit, a busy service shows a message, PowerPoint export works; the search is hidden inside Claude |
| `elements.test.js` | The Elements panel lists graphics, frames, photo grids and charts, and search narrows them; a chart takes typed numbers, pasted spreadsheet rows and a new chart type; a photo fills the selected frame instead of being added beside it, can be zoomed, and grids add empty frames; PowerPoint gets a real pie chart and pictures for the rest |
| `photoedit.test.js` | Edit photo opens in the Uploads panel; adjustments and filters change the slide and undo; a 16:9 crop drag and reset; a plain backdrop is removed (corners clear, middle kept), restored, and the photo still exports to PowerPoint; straighten, quarter turns, soft edge, outline and shadow on a cut-out, and one look used on every photo |
| `recap.test.js` | The social media recap caption (points, passages, questions, hashtag toggle, copy); the QR notes slide decodes to a short link, is replaced on update, and opens a phone page with no Bible text and personal notes that persist; the spelling check finds only real mistakes, fixes one and remembers an added word; alt text written inside the slide picture, each recap picture and the Share a verse picture (no box shown, files still open); the description, share picture and structured data in the page |
| `a11y.test.js` | Keyboard and screen readers: one main heading, Tab picks each thing on the slide and announces it, arrow keys move it, Tab past the last leaves the slide, slide thumbnails are named by their number, and home cards open with Enter |
| `tools.test.js` | Verse of the day shares and drafts; message notes, one section per slide with verse numbers, and Esc closes them; a send link opens as the other leader's own copy; the readability check finds a crowded slide and splits it; the Instagram carousel zip holds one picture per slide; Filipino screens leave slides alone and stay on after a reload; with the service worker, home and a Bible already used work offline; Ask a question gives passages without AI, then (with a mocked ChatGPT stream) links each reference to its verse, lists passages and follow-ups, keeps the conversation, and makes slides from an answer |
| `look.test.js` | Brand in light and dark mode; every template in the For church, Creative styles and General groups adds a slide without errors in a dark and a light theme; no "sermon" wording on slides |

Screenshots and exported files land in `tests/out/` (not committed), so you can look at them after a run.
