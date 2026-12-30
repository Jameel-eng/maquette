# Maquette

Describe a presentation and get designed slides that you can edit in every detail, change by asking AI, and present.

**Open the app: https://jameel-eng.github.io/maquette/**

## What it does

- **Creates a full deck from a request.** Pick the length, tone, language and theme, or add a PDF or text file as source material (PDFs are read by Claude, handwriting and tables included). Slides appear while they are being written, with speaker notes and a list of facts to confirm.
- **Edits everything.** Drag, resize, rotate, snap, group, lock and align. Text, pictures, shapes, icons, charts and tables. Undo covers every change.
- **Assistant.** Ask for small or large changes in plain words, for one item, one slide or the whole deck.
- **Ten themes**, plus your own colours and fonts. Changing the theme restyles the whole deck.
- **Slideshow** with transitions, step-by-step reveals, presenter window with notes and timer, laser pointer, pen and slide overview.
- **Design check** finds text that does not fit, weak contrast, overlaps and leftover placeholders, and fixes most of them.
- **Exports** to PowerPoint with editable text, shapes and tables, and to PDF. Backup files can be opened on another computer.
- **Arabic and other right-to-left languages** get a mirrored layout and matching fonts.

## Using the AI

There are two ways:

1. **With a Claude API key.** Choose *Connect Claude* and paste a key from the [Claude Console](https://platform.claude.com/settings/keys). Usage is billed to that account. The key stays in your browser and is sent only to Anthropic.
2. **Without a key.** The app prepares a request for you to paste into [claude.ai](https://claude.ai), then turns the reply into slides.

Your own outline or notes can also become slides with no AI at all.

## Your data

Presentations are saved in your browser, not on a server. Clearing the browser's site data removes them, so keep a backup file of anything important.

## Development

There is no build step and there are no dependencies.

```
python3 dev/serve.py
```

Then open http://localhost:4173. Tests run in the browser at http://localhost:4173/dev/tests.html.
