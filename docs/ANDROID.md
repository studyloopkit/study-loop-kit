# The Android app

For maintainers. Parents need none of this: they download the `.apk` from the project's GitHub **Releases** page
(see "Installing on a phone" below), or use the web app.

The Android app is the study app (`app/`) inside Capacitor's WebView, plus one small native plugin of ours. It has
no code of its own besides that plugin: every screen, rule and word is the same `app/` that runs in a browser.

| What | Where |
|---|---|
| The Android project (Capacitor 6, Java) | `android/` |
| The app's identity (application id) | `android/studyloop.properties`: the **one** place to change it |
| The version | `SLK.version` in `app/core/slk.js`: the one version string (versionName; versionCode = major·1000000 + minor·1000 + patch) |
| The native plugin | `android/app/src/main/java/org/studyloopkit/shell/SlkNativePlugin.java` |
| The page side of it | `app/ui/native.js` (`SLK.native`): the plugin inside the app, the web way in a browser |
| The release notice | `app/core/release.js` (pure; twin `tools/slk_release.py`) + `app/ui/native.js` |
| The build command | `python3 slk.py apk` (`tools/slk_cmd_apk.py`) |

## Building

You need, once:

- a **JDK 17** (`JAVA_HOME`);
- the **Android SDK** with `platforms/android-34` and `build-tools/34.0.0` (`ANDROID_HOME`);
- **Capacitor's Android library** (6.x) in `android/node_modules/@capacitor/android`: run `npm install` in `android/`
  once (needs the internet), or pass `--capacitor <a node_modules folder that has @capacitor/android 6>` and it is
  copied there (2.7 MB, git-ignored). The kit itself never needs npm.

Then:

```bash
python3 slk.py apk              # dist/study-loop-<version>-debug.apk, its size and SHA-256, id / SDKs / permissions
python3 slk.py apk --check      # the copy inside android/ and the APK in dist/ equal the sources
python3 slk.py apk --clean      # the same build, then Gradle's build folders are removed (about 30 MB)
```

What `slk apk` does:

1. copies the study app into `android/app/src/main/assets/public/` **from scratch** (never edit that copy): `app/`,
   the fonts `app/` names (`assets/fonts/`), `site/` (the shared lessons' list and pages) and the publishable files
   of `packs/` (the same layout as the published site, so every `../` address of the app works), and a first page
   that opens `app/index.html`. So the app works offline from the first launch, including *Lessons for my child's
   class*;
2. writes `capacitor.config.json` and `capacitor.plugins.json` (what `npx cap sync` would write for an app without
   npm plugins: no Node is needed) and copies the icons from `app/icons/`;
3. runs `android/gradlew --offline --no-daemon assembleDebug` with the version from `app/core/slk.js` and the lesson
   link address from `app/config.js`. If Gradle's cache (`~/.gradle`) lacks a dependency, run once with `--online`;
4. copies the APK to `dist/`, prints its size and SHA-256, the `aapt2 dump badging` facts (id, version, min SDK 24,
   target SDK 34, name «حَلْقَةُ المُراجَعَة» / Study Loop, permissions) and checks that the APK's copy equals the sources.

`android/` build outputs, `android/node_modules/`, the generated copy and config, and `dist/` are git-ignored.

### The bundled app or a shell around the site (`--hosted`)

| | default: the app's own copy | `--hosted`: a shell that opens `app/config.js` `pages` |
|---|---|---|
| First launch offline | works | needs the internet once (an offline page says so; later launches use the site's offline copy) |
| Updates of lessons' code, fixes | a new APK (the release notice says when) | at once, from the site |
| Where the child's data lives | the app's storage (`https://localhost`) | the site's address inside the app |
| Lesson links | made on the published site's address (`pages`), or the file when there is no site | the site's own address |
| Needs | nothing | `pages` set in `app/config.js` |

The default is the bundled copy, because no hosted address exists yet. **Do not switch a released app between the
two**: they keep the child's data under different addresses, so the progress would seem to disappear (a backup file
moves it).

## The native plugin (`SlkNative`)

In an Android WebView a download link, `navigator.share` with a file and reading the clipboard do not work
reliably, so every such call of the app goes through `SLK.native` (`app/ui/native.js`), which uses the plugin inside
the app and the web way elsewhere:

| On screen | In the app |
|---|---|
| *Save a backup*, *Save as a file*, a lesson file for *Offer this lesson* | the system's **Save to…** (`ACTION_CREATE_DOCUMENT`): Downloads, Drive… `.slkpack`/`.slksync` are saved as plain bytes so Android does not add `.zip` to the name |
| *Share* a lesson (file) | the share sheet with the file (`FileProvider`, `cache/share/`; files older than a day are deleted at the next share, at every start and every return to the app) |
| *أَرْسِلِ الصُّوَرَ إِلى مُساعِدي* / *Send the photos to my assistant* | the share sheet with the sheet's **photos as JPEG pictures** and the text (`shareFiles`, `ACTION_SEND_MULTIPLE`): chat apps take pictures; the `.slksync` zip is never pushed into a chat (it goes to the laptop, or *Save as a file*) |
| *Share* a lesson (link), *Send to my assistant* | the share sheet with the text; the text is also copied |
| *Paste the answer*, the voice key's *Paste* | the app reads its own clipboard (Android 12+ shows "pasted from clipboard") |
| *Offer this lesson*, *Report a mistake*, the release page | the phone's browser (`https` only); Offer opens the form after the file is saved |
| (the sheet on screen, a session, the marking card, Home asking the laptop) | `SLK.native.keepAwake(on)`: the screen stays on (the WebView has no Wake Lock API) |

**Opening files and texts from other apps.** The app is offered in *Open with* for `application/json`,
`application/zip`, `application/x-zip-compressed` and `application/octet-stream` (what file managers and chat apps
give a `.slkpack`, `.slksync` or `.json`), and in *Share to* for the same files and for **plain text**: a parent can
share the assistant's answer straight from the chat app to the study app, without the clipboard. A file goes to the
app's usual open-file flow (lesson, answer, backup); a text to the same reader as *Paste the answer*; a text that
holds a lesson link to that link. Files over 40 MB are refused with a plain message. Because any installed app can
send the app a text or a file, **an answer that arrives this way is shown first** — «هَلْ تُضيفونَ هذا الجَوابَ مِنْ
مُساعِدِكُم؟» / *Add this answer from your assistant?* with what it holds — and is added only after
«أَضِفْهُ» / *Add it* (a backup or another phone's file already asks *Restore?*).

**Photos.** The marking card has two buttons: «اِلْتِقاطُ صورَة» / *Take a photo* (`capture`: the camera app opens
directly, one photo a trip; no camera permission is declared, so none is asked) and «اِخْتِيارُ صُوَرٍ مِنَ الهاتِف» /
*Choose photos from the phone* (no `capture`, `multiple`: the gallery or files, several at once — a photo taken
before, or received in a chat). On Android a single `capture` input never offers the gallery, hence two buttons.
The camera's full-size photo (with the camera's EXIF, GPS included when geotagging is on) is written by
`SlkChromeClient` to `cache/capture/`, **inside the app**, never the shared `Pictures/` folder; the page asks the plugin
to delete it (`cleanCaptures`) as soon as its smaller copy (1600 px, no EXIF) is in the asset store, and whatever is
left (a cancelled photo, an app closed mid-way) is deleted at the next start.

**Scanning the laptop's code.** The app has no camera permission and the WebView has no `BarcodeDetector`, so
*Connect to the laptop* → «مَسْحُ الرَّمْز» / *Scan the code* takes **one photo** of the code with the camera app and
reads it on the phone with `app/core/qrread.js` (a QR reader in plain JavaScript); that photo is deleted at once. The
typed code and address stay as a fallback (a dash may replace the `:` that number keypads lack).

**Lesson links.** When `app/config.js` has `pages`, links on that site (`https://<host>/<path>/app/…#lesson=` and
`#open=`) can open in the app. The filter is not verified (`autoVerify="false"`), so on Android 12+ such links open
in the browser until the parent turns on *Open supported links* in the app's settings. To make them open in the app
by default later, publish `https://<host>/.well-known/assetlinks.json` with the app id and the SHA-256 of the
release key (`keytool -list -v -keystore …`) and set `autoVerify="true"`:

```json
[{"relation": ["delegate_permission/common.handle_all_urls"],
  "target": {"namespace": "android_app", "package_name": "<appId>",
             "sha256_cert_fingerprints": ["<AA:BB:…>"]}}]
```

A `github.io` project site cannot hold that file (it must be at the root of the host): it needs a custom domain or a
user/organisation site.

**The back button** is the page's back (the app keeps one history entry while away from Home); with nothing left, the
app goes to the background instead of closing, so a session is never cut.

## Permissions and privacy

- **One permission: `INTERNET`** (the voice service with the parent's key, the shared lessons' list, the release
  notice, the same-Wi-Fi exchange). `aapt2` also lists `<appId>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`: AndroidX
  adds it for the app's own broadcast receivers; no other app can hold it and it asks the parent nothing.
- **No cloud backup, no phone-to-phone transfer** of the app's data (`allowBackup="false"`, `dataExtractionRules`
  excluding everything): the child's answers leave the phone only in a file the parent makes (contract C7).
- **Plain http.** The same-Wi-Fi exchange with a laptop fetches `http://<private address>:<port>` from the app's
  `https://localhost` page. That needs `allowMixedContent` (Capacitor) and plain http in the network rules. Android
  cannot name private address ranges in `network_security_config.xml`, so plain http is allowed in general and
  narrowed where it can be: the app's own code fetches plain http only from a private IPv4 address with a port that
  the parent scanned or typed (`SLK.native.lanUrlOk`); the services it uses (`github.com`, `github.io`,
  `githubusercontent.com`, `googleapis.com`) are https only; only the system's certificate authorities are trusted;
  the app loads no page, script or style from another site. The remaining risk: on a hostile Wi-Fi someone on the same
  network can read or change that exchange. Use it at home.
- **The release notice** (below) sends one plain `GET` to `api.github.com`, without cookie, referrer or any header of
  ours, at most once a week.
- WebView debugging is off in every build.

## The release notice

When `app/config.js` has `repo`, the app (its own copy only, never the hosted web app, which is always current) asks
`https://api.github.com/repos/<repo>/releases/latest` at most once a week, compares the tag (`v0.2.0`) with
`SLK.version`, and shows a quiet Home card «إِصْدارٌ جَديدٌ مِنَ التَّطْبيقِ مُتاحٌ» / *A new version of the app is
available*: «تَنْزيلُ الإِصْدارِ الجَديد» / *Download the new version* opens the release's `.apk` itself (the first asset
named `*.apk` without `debug`, only from `https://github.com/<repo>/releases/download/`), so the phone downloads it
and offers to install it; without such an asset the button is *See the new version* (the release page).
«إِخْفاء» / *Hide* keeps that version's card away (a newer version shows again). Drafts and pre-releases are ignored;
an answer's link is used only when it is that repository's. Offline, rate limited or any error: nothing is shown and
nothing blocks. The device remembers `slk-release` `{checked, latest: {version, url, apk?}, hidden?}` in
`localStorage` (never in a backup). Attach **one** `study-loop-<version>.apk` to each release.

## The signing key (release builds)

Android installs an update over the app only when it is signed with **the same key**. Lose the key and every family
must uninstall (after *Save a backup*) and install again. So the owner makes **one** key, once, and keeps it safe:

```bash
keytool -genkeypair -v -keystore study-loop-release.jks -alias study-loop \
        -keyalg RSA -keysize 4096 -validity 10000
```

- Keep `study-loop-release.jks` **outside the repository** (`*.jks`, `*.keystore`, `*.p12` are git-ignored anyway),
  with two copies in two places (for example an encrypted USB stick and a password manager's file storage), and the
  passwords in a password manager. Never send it by chat or email; the release workflow (the only builder) reads it from
  two encrypted repository secrets, never from a file in the repository.
- Build a release with the key from environment variables (the command refuses without them and never makes a key):

```bash
export SLK_KEYSTORE=/safe/place/study-loop-release.jks SLK_KEY_ALIAS=study-loop
read -s SLK_KEYSTORE_PASSWORD && export SLK_KEYSTORE_PASSWORD
read -s SLK_KEY_PASSWORD && export SLK_KEY_PASSWORD
python3 slk.py apk --release     # dist/study-loop-<version>.apk
```

- Check the signature: `$ANDROID_HOME/build-tools/34.0.0/apksigner verify --print-certs dist/study-loop-<version>.apk`
  and write the certificate's SHA-256 in the release notes, so a parent (or a helper) can compare.
- Debug builds are signed with the machine's own debug key: fine for testing, but a debug APK from another machine
  will not install over it.

## Publishing a release

GitHub builds, signs and publishes it (`.github/workflows/release.yml`); nobody builds a release by hand.

1. Raise `SLK.version` in `app/core/slk.js` (the versionCode grows with it; a phone refuses a lower one).
2. Push the matching tag: `git tag v<version> && git push origin v<version>`.
3. The **Release** workflow checks that the tag is `v` + `SLK.version`, runs `python3 slk.py ci`, builds
   `study-loop-<version>.apk` signed with the project key, verifies it (`apk --check`, `apksigner`), and publishes the
   GitHub Release with the APK and notes in three languages (install steps, the APK's SHA-256 and the signing
   certificate's fingerprint, `tools/release_notes.py`). The site's Android buttons (`releases/latest`) and the app's
   release notice find it at once.

The key lives only in two repository secrets (*Settings → Secrets and variables → Actions*): `SLK_KEYSTORE_B64` (the
`.jks` file, base64) and `SLK_KEYSTORE_PASSWORD` (the store and the key share it; the alias is `study-loop`). The
workflow writes the key to the runner's temporary folder for the build and deletes it after. *Run workflow* by hand
(no tag) builds the signed APK as a downloadable artifact without publishing anything. The application id
(`android/studyloop.properties`, `org.studyloopkit.app`) is final since the first release.

## Installing on a phone (for the README and the parents' guide)

1. On the phone, open the project's GitHub page → **Releases** → the newest one → tap `study-loop-<version>.apk`.
2. Android asks once to allow installing from the browser: allow it (Settings → *Install unknown apps*), then
   **Install**.
3. Updates: download the new `.apk` the same way and install it over the old one; the progress stays.

## What was checked, and what was not

**Stage 6 review (2026-12-02, rebuilt APK).** `slk apk` rebuilt offline; `aapt2 dump badging`: the same id, version,
SDKs, label and the one permission; the `FileProvider` paths are `cache/share/` and `cache/capture/` only. In headless
Chrome (stub `window.Capacitor`, no `BarcodeDetector`, like the WebView): *Scan the code* = a photo read by
`qrread.js`, then `cleanCaptures`; *Send the photos* → `shareFiles` with two `image/jpeg` files and the text (no
`.slksync` in the chat); the release card → `openUrl` of the `.apk`, *Hide*; a text from another app asks before
adding. Still **not on a real phone**: `SlkChromeClient`'s camera hand-off (`EXTRA_OUTPUT` to a `cache/` FileProvider
URI is the standard way, but camera apps differ), `ACTION_SEND_MULTIPLE` with text in WhatsApp / Gmail / the
ChatGPT, Gemini and Claude apps (some drop the text: the text is also on the clipboard), and reading a real photo of a
laptop screen (moiré, glare) with `qrread.js`.

Checked on the build machine (2026-12-02): the debug APK builds offline from the Gradle cache (one online run was
needed once for AGP's `aapt2` jar); `aapt2 dump badging` shows id `org.studyloopkit.app`, version `0.1.0` (1000),
min SDK 24, target SDK 34, the label «حَلْقَةُ المُراجَعَة» (Arabic phones) / Study Loop, and the one permission;
`slk apk --check` finds the APK's web copy equal to the sources. In headless Chrome, the APK's own web copy served at
`https://localhost` with a stub `window.Capacitor` and a mock `SlkNative`: no service worker, *Save a backup* →
`saveFile`, *Share* (file without a site, link with one) → `shareFile` / `shareText`, *Send to my assistant* →
`writeClipboard` + `shareText`, *Paste the answer* (a reply wrapped in chat text) and the voice key's *Paste* →
`readClipboard`, a `.slkpack` the app was opened with, a lesson link and a shared text → the app's flows, *Offer*
(file saved, then the form), the release card (one request, no cookie or referrer, once a week); and the same page
without Capacitor keeps the browser's download and never asks GitHub. Node and Python tests cover the rest.

**Not tested on a real phone or an emulator** (none was run): the Java plugin's behaviour (share sheet, *Save to…*,
clipboard, `FileProvider` grants with each receiving app), *Open with* / *Share to* from real file managers and chat
apps (WhatsApp, Gmail, Telegram, Files) and the MIME types they actually send, camera capture through the file
chooser, the back button, the adaptive icon on different launchers, RTL system bars, Android 7 (API 24) devices, the
mixed-content fetch to a laptop on the same Wi-Fi, and installing an update over an older version. Do these on at
least one Android 14 and one old phone before the first public release.
