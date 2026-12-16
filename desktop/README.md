# DesignSlide desktop app

The same DesignSlide as the website, in its own window on Windows, Mac and Linux. It is made with
[Electron](https://www.electronjs.org).

- **Works offline from the first time it opens.** The app, every built-in Bible, all the slide fonts, photo background removal
  and the PowerPoint export are inside it. ESV, NIV and NLT, photo search and AI drafting still need a connection.
- **Presentations are kept on the computer**, separate from any browser. Use **Back up all** on the dashboard to move them to
  or from the website version.
- **Presenter view** opens the slides in a second window that you can drag to the projector or TV.
- Links (Help, GitHub, credits) open in your usual browser.

## Getting it

Download the installer for your computer from the
[latest release](https://github.com/jonlazaroapp/DesignSlide/releases/latest):

| Computer | File | Notes |
| --- | --- | --- |
| Windows | `DesignSlide-Setup-1.1.0-x64.exe` (`-arm64.exe` for ARM laptops) | If SmartScreen warns, choose **More info → Run anyway**. |
| Mac | `DesignSlide-1.1.0-mac.dmg` (Intel and Apple silicon) | Drag DesignSlide to Applications. The first time, right-click it and choose **Open**. If the Mac says it is damaged, run `xattr -cr /Applications/DesignSlide.app` in Terminal. |
| Linux | `DesignSlide-1.1.0-x86_64.AppImage` or `DesignSlide-1.1.0-amd64.deb` | Make the AppImage executable, then run it. |

The installers are not signed with a paid Apple or Microsoft certificate, which is why Windows and macOS ask once before
opening them.

## Building it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
cd desktop
npm install
npm start          # run it
npm run dist       # make an installer for this computer, in desktop/dist
```

`npm start` and `npm run dist` first run `prepare.js`. It copies `index.html`, `bible/` and `icons/` from the repository into
`desktop/app`, so the desktop app is always the current website version. It also downloads the Google Fonts the slides use
and the background-removal model into `desktop/app/offline`, so nothing needs the internet later. The MediaPipe and
PptxGenJS libraries come from `node_modules`.

### A new release for everyone

GitHub builds all three at once. Raise `version` in `desktop/package.json` and push to `main`. The **Desktop app** workflow
(`.github/workflows/desktop.yml`) sees there is no release for that version yet, builds on Windows, macOS and Linux, and
publishes the installers as a GitHub Release tagged `desktop-v<version>`. Pushing a tag such as `desktop-v1.2.0` does the
same. You can also run it by hand from the **Actions** tab to get the files without a release.

Once the first release is out, set `DESKTOP_READY` to `true` in `index.html` so the website's About section links to it.
