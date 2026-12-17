# 🎸 Fretlab

**A free guitar tab studio that runs in your browser.**
Write, upload and play guitar tabs with bends, hammer-ons, slides and vibrato. Slow them down, loop the hard parts, and play along with a YouTube video. No account, no subscription, no ads.

👉 **[Open Fretlab](https://naghiyev1.github.io/fretlab/)**

<!-- Add a screenshot later: drag an image into this file while editing on GitHub -->

---

## ✨ Features

**Write tabs easily**
- Click a fretboard to add notes. You don't need to learn any code.
- One-click techniques: bends (½, full, release, pre-bend), hammer-ons and pull-offs, slides, vibrato, palm mute, harmonics, dead notes, tapping and more
- Live preview as you type, plus chords, rests and dotted notes

**Play and practice**
- Hear any tab played back with a cursor that follows along
- Speed from 25% to 150%, so you can learn slowly and build up
- Loop the whole song or just a few bars (drag across them)
- Metronome and count-in

**Play along with the real song**
- Paste a YouTube link or load an audio file as a backing track
- It starts, stops and changes speed together with the tab
- Mute the tab sound to play along with the original recording

**Upload and organise**
- Opens Guitar Pro files (.gp, .gp3, .gp4, .gp5, .gpx), MusicXML and alphaTex
- Favorites, search and setlists with auto-play to the next song
- Download as Guitar Pro, MIDI, text or PDF
- Share a tab with a link, no account needed

**Audio → Tab (beta)**
- Turn a recording into a draft lead tab, including bends and vibrato
- Runs entirely in your browser, so your audio is never uploaded
- Works best on a single instrument or voice. Expect to tidy up the result.

---

## 🔒 Your data stays with you

Fretlab has no server and no accounts. Your tabs, favorites and setlists are saved **only in your own browser**.

- Use **Back up** in the Library to save everything to a file
- Use **Restore** to load it on another device or browser
- Clearing your browser data deletes your tabs, so back up now and then!

---

## 🚀 Getting started

1. Open the app and try the **Technique Tour** demo tab
2. Press **+ New tab** and click the fretboard to write your own
3. Or drag a Guitar Pro file anywhere onto the page

**Keyboard shortcuts:** `Space` play/pause · `L` loop · `−` / `+` speed · `Ctrl/⌘ + S` save

---

## 🛠️ Built with

- [alphaTab](https://alphatab.net): tab rendering and playback (MPL-2.0)
- [Basic Pitch](https://basicpitch.spotify.com) by Spotify: audio-to-notes AI (Apache-2.0)
- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference): backing tracks
- Plain HTML, CSS and JavaScript, hosted free on GitHub Pages

---

## 💻 Run it yourself

There's no build step. It's just three files: `index.html`, `styles.css` and `app.js`.

To host your own copy:
1. Fork this repository
2. Go to **Settings → Pages**
3. Set Source to **Deploy from a branch**, branch `main`, folder `/ (root)`, then press **Save**
4. Your copy will be live at `https://your-username.github.io/fretlab/` within a minute or two

To run it on your computer, serve the folder with any local web server (for example `npx serve`). Opening `index.html` directly won't work, because browsers block some features for local files.

---

## 🤝 Contributing

Ideas, bug reports and pull requests are welcome! Please [open an issue](https://github.com/naghiyev1/fretlab/issues) to suggest a feature or report a problem.

---

## ⚖️ A note on copyright

Fretlab is a tool for writing and practising music. It doesn't include or host copyrighted tabs. Tabs you create or upload stay in your own browser. Please respect the rights of songwriters and publishers when you share tabs.

---

## 📄 License

[MIT](LICENSE): free to use, change and share.
