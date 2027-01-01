# WorkDeck — Teams + Outlook on Android, without the official apps

WorkDeck is a small Android app (≈160 KB) that runs **Microsoft Teams** and **Outlook** on the web inside the phone's own Chrome engine (Android System WebView). It is built to do the things the "desktop browser" apps can't:

| Feature | How WorkDeck does it |
|---|---|
| **Stay signed in** | Your Microsoft sign-in (cookies + storage) is never cleared — not when you close the app, swipe it from Recents, or restart the phone. Only a password change, a Microsoft-side sign-out, or signing out in WorkDeck ends it. |
| **Several Microsoft accounts** | One drop-up per account in the bottom bar — **CRAFTWW**, **OMC**, **ACXIOM** to start with, and **+** to add more. Each account has its own Teams + Outlook, its own sign-in and its own settings, and they all notify at the same time. |
| **Teams calls with mic & speaker** | Grants the microphone/camera to Teams' WebRTC calling (the reason other apps fail). During a call a **speaker button** switches between **Speaker, Phone earpiece, Bluetooth, Headset**. Bluetooth/wired headsets are used automatically when connected. |
| **Background notifications** | A foreground service keeps Teams & Outlook connected. Web notifications are turned into real Android notifications (with sound, lock-screen, tap-to-open). Incoming calls ring and show a **full-screen call alert** with *Answer / Decline*. |
| **Stays in memory** | Teams & Outlook keep running even after the app is closed or swiped away from Recents, and start again after a reboot. |
| **Desktop ⟷ mobile view** | One tap per app. Desktop view looks like Chrome on a Windows PC. |
| **Zoom in / out** | Pinch-zoom always works, plus zoom buttons, "Fit", text size, and desktop page width. |
| **Simple setup** | One setup screen with an **"Allow everything"** button. |
| Also | Unread badges, file downloads & uploads, meeting links from other apps open in WorkDeck, `mailto:` links open Outlook compose, picture-in-picture during calls, dark mode, auto-recovery if Android kills the page, Outlook ↔ Teams links open in the right tab. |

> WorkDeck is an independent, open-source app. It is **not made by or affiliated with Microsoft**. Teams and Outlook are trademarks of Microsoft Corporation. WorkDeck only shows Microsoft's own websites; it has no ads, no analytics and sends your data nowhere else.

---

## Single-app editions: OMC Teams, OMC Outlook, CRAFTWW Teams, CRAFTWW Outlook (1.0.5)
**1.0.5 (all four; seen in Teams): "Your browser version isn't supported" after a restart or after some time.**
* **The cause in the app:** when Teams' page failed to load several times in a row - normal right after a restart or when the phone switches networks, while the connection is still coming up - the app's repair ran through its steps, and the last one **turned Teams' service worker off** (for good up to 1.0.3, for a day in 1.0.4). The new Teams doesn't run without its service worker: it answers *"Your browser version isn't supported"*, as in a private window. The app then wrongly asked to update Android System WebView - which was up to date (Chrome 159; the Play Store offered only "Remove updates").
* **Now:**
  * service workers are never turned off, and whatever an earlier version turned off is switched back on when the app starts;
  * for 30 seconds after the network (re)connects, failures count as the network settling: no repair, the page is loaded again once it has settled;
  * if Teams still says the browser isn't supported while WebView is up to date, the app starts Teams afresh at its own address (its service worker renewed; sign-in and stored data stay), at most once every 10 minutes. The "Please update Android System WebView" message only comes when WebView really is old.
* 1.0.5 installs over 1.0.4 (same key) and keeps the sign-in.

**1.0.4 (all four): asked to sign in again and again.**
* **The cause in the app:** when a page failed with Android's generic *net::ERR_FAILED*, the app took that for the site's broken background helper (its service worker - the 1.0.1 problem) and "repaired" the site: it **deleted the site's stored data** (its IndexedDB - where Microsoft's sign-in library keeps its keys and Teams and Outlook their session) and, if the page failed again, turned the helper off for good. But the same error also comes when the phone simply has **no network for the app**, which is normal in the background: Doze, battery saver and Data Saver cut apps off, Wi-Fi hands over to mobile data. And the app reloads its pages in the background (every 12 hours, and after Android restarts them). A reload at night without network could so wipe the sign-in. Now:
  * the repair never touches a site's stored data or cookies - it only removes the broken service worker and its caches;
  * a page that fails while the phone has no usable network is not "repaired" at all: it is loaded again by itself when the network is back - also when Doze or battery saver lets the app back onto the network;
  * the 12-hour background reload waits for working internet;
  * the last repair step (service workers off for the site) lasts a day instead of for good;
  * a completed sign-in is written to storage at once (not up to 30 s later).
* **The activity log now tells why a sign-in page appeared** (hold **Reload** in the **Aa** panel to share it): each *sign-in page shown* line says what was left of the Microsoft sign-in - *kept signed in* (then the request came from Microsoft or the company's rules, such as "sign in again every N hours", which no app can or should get around), *a browser session only*, or *no Microsoft session cookie* - how long after the last sign-in it came, and whether the network was down. Reloads the app does by itself are noted too. Cookie names only, never their values.
* Tip: when Microsoft asks **"Stay signed in?"**, tap **Yes** - that is Microsoft's own switch for staying signed in on this phone.
* **1.0.4 is signed with a new key** (the old one was lost; it was never in this public repository). Android installs it only after the old app is removed: uninstall 1.0.0-1.0.3 first, then install 1.0.4 and sign in once. Later updates install over 1.0.4 as usual.

**1.0.3 (Teams):**
* **Bluetooth calls: the other person heard the voice breaking up.** On phones the browser engine switches the headset to its call profile right as it opens the microphone; Android records from the headset only if that link is already up when the microphone starts - otherwise it can record the phone's own microphone (in a pocket, on the table) while the sound plays in the headset. Now:
  * the microphone waits (at most 4 s - the link can take over 2 s while the ringtone still plays in the headset) until the headset's call link is up, then opens - so the headset's microphone is the one recorded;
  * the microphone stays open for the whole call (a spare copy), so Teams closing and re-opening it can't drop the headset's call link in between;
  * the link is given time to come up instead of being asked for again and again (that restarted it), and Teams is told about device changes only when its device list really changes;
  * if the phone's own microphone records anyway (the link came up too late, or the headset was switched on during the call - Android keeps a microphone that is already open on the phone), the call is switched over once more; if the phone's microphone still records, the call moves to **Bluetooth sound, phone microphone** (a clean setup instead of a headset link whose microphone isn't used) and the app says so. The next call starts on the headset's microphone again;
  * new choice in the call-audio button and the call notification: **Bluetooth sound, phone microphone** - the call plays in the headset (its better music profile) and you talk into the phone. If the headset's call link drops twice in two minutes, the call moves there by itself. Once you pick it, later calls start with it; picking the headset again switches back;
  * every step of a call (devices, link up/down, which microphone records, where the sound plays, Teams re-opening the microphone) goes into the activity log - hold **Reload** in the **Aa** panel to share it after a bad call.
* **No more ringing for chat messages that say "call".** A message's notification carries what the person wrote; the old check rang for any marked-as-important notification containing "call" (and for "Missed call from..."). Now only Teams' call templates as a whole ring ("Incoming call", "Alice is calling you"), Teams' own call screen with Accept *and* Decline in one box, or its ringtone. The activity log says what made the app ring.
* **No "Seen" for the last-opened chat while the chat list is shown.** In Teams' phone layout the chat you left stays selected, and Teams treats it as open: its next messages were marked read. Now, while no conversation is on screen (and no call is going on), Teams is told it is hidden and not focused - as when the screen is off - and its read receipt is kept back. Opening a chat (or tapping its notification) marks it read as usual.

**1.0.2:** Outlook signed the account out by itself after some time, ending on Microsoft's *"You signed out of your account"* page with nothing to tap. That page is a real sign-out, not an unsupported browser. The usual cause is Microsoft 365's **idle session timeout**, a setting of the company: a web session nobody clicked or typed in for a set time is signed out (Outlook on the web is covered, Teams is not - which is why only Outlook did it). A browser tab is normally closed or asleep long before; these apps keep the page running all day for notifications, so the timeout always arrives. Now:
* **A sign-out nobody asked for is not carried out.** When the page heads for a sign-out address and you didn't touch the app in the last 45 seconds (or it isn't on screen), the app doesn't go there and loads Outlook again - still signed in, because the sign-in was never ended. Your own **Sign out** works as before.
* **No dead end:** after a sign-out that was carried out, the app goes back to Outlook's sign-in page by itself.
* **Activity log:** the app notes, on the phone only, every sign-out it refused or carried out, sign-in pages that appeared, and pages that failed to load (times and page addresses without their parameters; no messages, no passwords). Hold **Reload** in the **Aa** panel to share it - it shows exactly what happened if you are ever signed out again.
* **What it can't and doesn't change:** anything Microsoft enforces on its servers - signing in again after a set number of hours or days, a changed password, a blocked account. Then Outlook shows its sign-in page and you sign in. Choosing **Yes** at *"Stay signed in?"* when signing in is Microsoft's own switch against the idle timeout.
* The timeout is a security setting of your company for browsers on phones and computers it doesn't manage; with this version the app no longer follows it. If your company requires it, WorkDeck's setting *Stay signed in* (Settings → Advanced) turns this off; the single-app editions have no settings screen, so ask for a build with it off.

**1.0.1:** after a fresh sign-in, Teams could stop at Android's *"Webpage not available … net::ERR_FAILED"* page with no way out. The cause appears to be Teams' own background helper (its service worker) failing to deliver the page - the device tests reproduced it on Android 14 and 15, also in WorkDeck after Android restarted the app. Android shows its error page then without telling the app, and Android's storage-clearing function leaves service workers in place. Now the app notices the error page itself (also when Android reports nothing) and recovers on its own:
* it loads Teams again;
* if that fails too, it removes Teams' service worker and its caches (it hands Android a replacement worker that deletes them and itself at the next update check) and Teams' stored files - your sign-in stays - and loads Teams again, twice if needed;
* if it still fails, it turns service workers off for Teams in that app (notifications don't need them) and loads it again;
* only then does it show its own *Can't load this page* screen, with **Retry**.

A page that is still loading (slow network) is never taken for a failure. A successful load starts the steps over.

The **Aa** panel also has a **Reload** button now. The same recovery is in the code shared with WorkDeck.

Four separate, minimal apps made from WorkDeck's code, one per account and app:

| App (name under the icon) | Icon says | Package | Starts as |
|---|---|---|---|
| **OMC** | TEAMS | `com.workdeck.omc.teams` | Teams, mobile view |
| **OMC** | OUTLOOK | `com.workdeck.omc.outlook` | Outlook, mobile view (as a computer browser: OMC's sign-in policy blocks phone browsers) |
| **CRAFTWW** | TEAMS | `com.workdeck.craftww.teams` | Teams, mobile view |
| **CRAFTWW** | OUTLOOK | `com.workdeck.craftww.outlook` | Outlook, mobile view |

* **Only the app itself:** the page fills the screen. There's no bottom bar, no account buttons and no menus. A small, faint **Aa** button on the right edge opens *text size* (A−, A+) and *zoom* (−, Fit, +). Drag it up or down if it covers something.
* **Links stay in the account:** a link you tap opens inside the same app, signed in as that account, with a bar showing its name and a **×** to close it (Back on its first page closes it too). A Teams meeting link in OMC Outlook opens in the **OMC Teams** app (and an Outlook link in OMC Teams opens OMC Outlook), when that app is installed.
* **Each app is separate:** each one has its own sign-in, background connection and notifications. All four and WorkDeck can be installed at the same time. Install only the ones you need.
* **Calls (the Teams apps):** the call's sound goes to a **Bluetooth or wired headset** if one is connected. Otherwise it goes to the **earpiece for voice calls** (the screen turns off at your ear) and the **loudspeaker for video calls**, like a phone's own dialler. During a call, a button on the right edge shows where the sound is (*Earpiece*, *Speaker*, your headset's name); tap it to switch. A headset that connects mid-call takes the call over, and if it disconnects the call falls back to the phone. Switching on the camera in an earpiece call moves the sound to the loudspeaker. The *call in progress* notification has the same buttons.
* **Install:** open each APK and tap *Install*. On first start, tap **Allow everything**, then **Start …**, then sign in with that company's account.

### Call audio: what changed (for these apps, and next for WorkDeck)
The phone's browser engine (Android System WebView) picks a call device on its own every time Teams opens the microphone: a headset if one is connected, otherwise always the **loudspeaker**, never the earpiece. It also re-picks when a headset connects or disconnects. WorkDeck used to put your choice back only 0.4–2.5 seconds later, so you'd hear a burst from the loudspeaker at the start of a call or when Teams re-opened the microphone. Teams also re-applies the microphone it saved last time at the start of every call, which could pull a call off your Bluetooth headset. Now:
* WorkDeck notices any change of the call device and restores the right one within about 0.05 s.
* Teams' saved device at the start of a call is ignored; only a device you pick during the call counts.
* A call is followed by its connection, not just the microphone, so muting or Teams re-opening the mic never loses the device you picked.

## What's new in 1.4.2
* **Messages are no longer marked as read ("Seen") without you seeing them.** Teams marks a chat's new messages as read whenever it believes you're looking at that chat, and tells the sender (and a group) *Seen*. Since 1.4.0 WorkDeck keeps Teams fully awake in the background, so Teams had more chances to guess wrong — above all with the **group chat you last had open**:
  * **Lock screen:** when a Teams call rang while the phone was locked, WorkDeck turned the screen on and showed Teams **over the lock screen**, with that chat open — and after a missed or declined call it **stayed allowed over the lock screen**, so each time the screen lit up (a notification, the power button) Teams could count the open chat as read. Now WorkDeck is shown over the lock screen only while a call rings or is in progress, and never counts as "looked at" there.
  * **Only when you're really looking:** Teams/Outlook are told they're visible and focused only while WorkDeck is in front, the phone is unlocked, no dialog covers it, and you've touched the screen in the last 5 minutes (or you're in a call). Every signal a web app uses for "the user is reading this" follows that: page visibility, window focus, and whether a message is on screen. Off screen, in the background, on the lock screen or after you leave the phone alone, nothing is marked as read; you get a notification instead.
* Want no *Seen* at all, even for chats you do open? That's Teams' own setting: Teams → **Settings → Privacy → Read receipts** off (it also hides other people's *Seen* from you).

## What's new in 1.4.1
* **"You can't get there from here – You must use Microsoft Edge"** (a company's sign-in policy, e.g. OMC's *One Workplace* page) is now handled. Many companies block **phone** browsers but allow computer browsers. In **mobile view** WorkDeck presents itself as a phone browser, so such a company blocks it — in desktop view (the default) it presents a computer browser and is let in. WorkDeck now recognises the policy page, switches that account's app to a **computer identity while keeping the phone layout**, reloads it and tells you. If a company refuses computer browsers too (only its company-managed Edge app is allowed), WorkDeck explains that and offers **Open in Edge**; the page's own *Launch in Edge* button works too.

## What's new in 1.4.0
* **Instant notifications, also after hours in the background.** Android's browser engine slows down web pages it thinks nobody sees — a page that isn't on screen gets its timers run at most once a second, after a few minutes only once a minute. That's what delayed Teams' and Outlook's live connection, so messages, mail and calls came late or only when you opened the app. WorkDeck now keeps every account's Teams and Outlook **fully awake** when they're not on screen — while you use another tab, when WorkDeck is behind other apps, and after you swipe it away from Recents. The engine only does that for pages attached to a window, so off-screen pages live in WorkDeck's own **invisible background window** (a private virtual display — no extra permission, nothing is shown or drawn). The pages are still told they're "hidden", so Teams and Outlook keep sending their notifications, and screen updates they'd normally wait for (new messages, the incoming-call screen) still happen.
* **No message lost while a page reloads.** When Teams/Outlook reload (network change, crash recovery, the 12-hour refresh), messages that arrive meanwhile are announced afterwards instead of being counted as already seen.
* **Self-check:** a bar on top warns when a phone setting will delay notifications (battery optimisation on, background use restricted, notifications off, ...) with a one-tap **Fix**; also in ⋮ → Settings → *Check notification reliability*.
* **Watchdog:** every 15 minutes (also in deep sleep) WorkDeck checks it's still running and reconnects; if the phone stopped it and won't let it restart, you get a "tap to reconnect" notification.
* Setting: ⋮ → Settings → *Instant notifications* (on by default; uses a little more battery).

## What's new in 1.3.0
* **Send phone files in Teams and Outlook** — photos, videos, PDFs, documents, anything:
  * While you type in a chat or email, a **📎 button** appears in the bottom bar: tap it, pick one or more files, and they are added to the message (WorkDeck hands them to the message box the same way dragging files onto it does). Also in ⋮ → *Attach files from phone…*.
  * From any app (Gallery, Files, WhatsApp, Drive…): **Share → WorkDeck**, pick the account and Teams or Outlook, then tap the chat's message box if it isn't open yet. Shared text is typed into the message box.
  * Teams' and Outlook's own *Upload from this device* now show Android's full file picker (any file type, several at once).
* **Links open inside their account.** A link you tap in an account's Teams or Outlook opens as a **new tab of that same account** (signed in as that account), named after the page. It is listed in that account's drop-up with a **×** to close it — Teams and Outlook always stay. A slim bar on top of the page shows its name, a ×, reload and *open in the phone's browser*. **New tab…** in every drop-up (and in ⋮) opens any address, a search, or a quick link (Microsoft 365, OneDrive, SharePoint, calendar) in that account. Back on a link tab's first page returns to Teams/Outlook. Prefer the phone's browser? ⋮ → Settings → *Open links inside WorkDeck* off.
* **Choose the notification sound** for Teams messages and for Outlook mail (⋮ → Settings → *Notification sounds*): any of the phone's sounds, any sound file, the default, or silent.
* **Louder notifications: 300%** by default, adjustable from 100% to 400% (*Notification loudness*). WorkDeck plays the sound itself with Android's loudness boost. Silent/vibrate mode, Do Not Disturb and calls in progress still keep it quiet.
* **Bluetooth and headset microphones in Teams.** Teams' microphone list now has *Phone microphone*, *Bluetooth: <your headset>* and *Headset microphone* (plus *Automatic*). Picking one moves the call to that device — on Android a headset's microphone and speaker always go together.
* **Steadier call audio.** WorkDeck now owns the call's audio device: it switches to call audio as soon as Teams opens the microphone, keeps checking during the call and puts the sound back where you chose if anything else moves it, waits for a Bluetooth headset's call audio to come up (and falls back cleanly if it can't), follows headsets being connected/disconnected mid-call, and the **volume keys control the call volume** during a call.

## What's new in 1.2.0
* **Several Microsoft accounts at once.** The bottom bar now shows one button per account: **CRAFTWW**, **OMC** and **ACXIOM**. Tap one and a **drop-up** opens with that account's **Teams** and **Outlook** (with unread counts) and its settings. Tap **+** to add another account; rename, re-colour, re-order or delete accounts under ⋮ → **Manage accounts**.
* **Every account is completely separate:** its own Microsoft sign-in, cookies and storage (signing in or out of one never touches the others), and its **own settings** — work/personal, Teams and/or Outlook, desktop/mobile view, text size, notifications, *keep running*, custom start pages.
* **All accounts notify in the background.** Notifications say which account they belong to (e.g. *OMC · Teams*), and tapping one opens the right account. The red number on an account button is its total unread.
* **Outlook notifications fixed.** Outlook on the web shows no unread count in its title and only sends browser notifications when switched on in its own settings, so WorkDeck got nothing. WorkDeck now reads the **Inbox unread number** itself and notifies you about new mail (with the sender and subject), and removes the notification when the mail is read.
* **Updating from 1.1.0:** install over it — you stay signed in. Your existing sign-in becomes the **CRAFTWW** account (rename it if it's a different company). The other accounts need an up-to-date **Android System WebView** (Play Store); if it's too old, those accounts show an *update WebView* page instead of mixing up sign-ins.

## What's new in 1.1.0
* **Teams now detects the phone's microphone, camera and speaker.** Android WebView tells websites that microphone/camera are "blocked" and hides all device names, so Teams thought there were none. WorkDeck now answers from Android's real permissions and gives Teams a proper device list: *Phone microphone*, *Front/Back camera*, and speakers *Phone speaker (loud)*, *Phone earpiece*, *Bluetooth*, *Headset*. Choosing a speaker in Teams' device settings switches Android's call audio.
* **Message notifications even when Teams doesn't send one.** When the unread count goes up while you're not looking, WorkDeck posts a notification itself (with the sender and message preview when it can read them). If Teams does send its own notification, that one is used instead — no duplicates.
* **Incoming calls ring even without a Teams notification:** WorkDeck notices Teams' incoming-call screen (Accept/Decline) in the background and rings, and stops when the call is answered elsewhere or missed.
* Install it over 1.0.0 — you stay signed in.

## 1. Install (step by step)

1. **Download the APK** on your phone:
   open **[release/WorkDeck-1.4.2.apk](release/WorkDeck-1.4.2.apk)** on GitHub and tap **Download** (or use the APK file you were sent).
2. Open the downloaded file (tap the download notification, or open *Files → Downloads*).
3. If Android says *"For your security, your phone is not allowed to install unknown apps from this source"*: tap **Settings → turn on "Allow from this source"**, then go back.
4. Tap **Install**. If **Play Protect** warns about an unknown app, tap **More details → Install anyway** (it warns about every app not from the Play Store).
5. Tap **Open**.

Requirements: Android 8.0 or newer, and an up-to-date **Android System WebView** or **Google Chrome** from the Play Store (update them if Teams says the browser is not supported).

## 2. First-time setup (1 minute)

The setup screen opens automatically:

1. **Your Microsoft account** — choose *Work or school (Microsoft 365)* or *Personal (Outlook.com / Hotmail / Teams free)*. (On first setup this is used for all accounts; each account can be changed later.)
2. **What do you want to use?** — Teams, Outlook, or both.
3. **Permissions** — tap **Allow everything** and accept every Android prompt:
   * **Microphone** (needed for calls), **Camera** (video), **Notifications**, **Nearby devices** (Bluetooth headsets),
   * then **"Let app always run in background?" → Allow** (battery).
   * On Android 14+, tap **Open** next to *Incoming-call screen* and switch it **on** (lets calls appear on the lock screen).
   * On Xiaomi / Redmi / POCO / Oppo / Realme / Vivo / OnePlus / Samsung / Huawei / Honor phones also tap **Open** next to *Phone-maker battery settings* and allow **Autostart** / set battery to **No restrictions / Unrestricted**. Then open Recents and **lock** WorkDeck (padlock icon) if your phone has that.
4. Tap **Start WorkDeck**.

## 3. Sign in (once per account)

1. WorkDeck opens **CRAFTWW → Teams**, showing the Microsoft sign-in page. Enter that account's email and password (and the company's sign-in / MFA if asked).
2. When Microsoft asks **"Stay signed in?" → tap Yes** (tick "Don't show this again"). This is what keeps you signed in permanently.
3. Tap **CRAFTWW** in the bottom bar → **Outlook**. It normally signs in automatically with the same account (otherwise sign in once the same way).
4. Tap **OMC** → **Teams** and sign in with the OMC Microsoft account; then **OMC → Outlook**. Do the same for **ACXIOM**. Each account remembers its own sign-in.

### Turn on notifications inside Teams / Outlook (once)
* **Teams**: notifications are on by default. To check: profile picture → **Settings → Notifications and activity**.
* **Outlook**: WorkDeck notifies about new Inbox mail by itself. For calendar reminders too, turn on **Settings (gear) → General → Notifications → desktop notifications** in Outlook (once per account).

## 4. Using WorkDeck

The bottom bar:

| Button | What it does |
|---|---|
| **CRAFTWW** / **OMC** / **ACXIOM** … | Tap: drop-up with that account's **Teams** and **Outlook** (unread counts in brackets) and *settings…*. **Long-press**: jump straight to the app that account used last. The highlighted button (with the Teams/Outlook icon) is the one on screen. Red badge = that account's unread total. |
| **+** | Add another Microsoft account. |
| **📎** (while typing a message) | Attach files from the phone to the chat / email. |
| 🔊 **Speaker** (only during a call) | Tap: cycle Speaker → Earpiece → Bluetooth. Long-press: pick from a list. |
| 🖥 / 📱 | Switch **desktop ⟷ mobile view** for the current app. |
| 🔍 **Zoom** | Shows the zoom bar: **−  Fit  +**, text size **A− / A+**, and the desktop page **Width** (smaller width = bigger text). Pinch-zoom works too. |
| ⋮ **Menu** | Reload, start page, hide toolbar (full screen), open in browser, **Manage accounts**, **Add account**, Setup & permissions, Settings, **Quit**. |

* The **back** button goes back inside Teams/Outlook; at the start it just goes to the home screen and WorkDeck **keeps running**.
* The notification **"WorkDeck is connected"** must stay (Android requires it for background apps). You can long-press it → turn the "Running in background" category to *silent/minimized*. Its **Quit** button fully stops WorkDeck (you stay signed in).

### Accounts
* **Switching:** tap the account's name, then *Teams* or *Outlook*. Everything keeps running in the background, so switching is instant and every account keeps notifying.
* **Add an account:** **+** in the bottom bar (or ⋮ → *Add account*): type a short name (e.g. the company), choose work or personal, then sign in.
* **Account settings:** tap the account → *NAME settings…* (or ⋮ → *Manage accounts* → the account): **name**, **colour**, work/personal, **use Teams / use Outlook**, desktop/mobile view per app, custom start pages, **keep running for notifications**, Teams/Outlook notifications on/off, **move left/right**, **sign out of this account**, **delete account**.
* **Memory:** every account that keeps running holds its Teams and Outlook in memory. An account starts running the first time you open it. On phones with little memory, switch *Keep running for notifications* off for accounts you rarely use (they still work when you open them).
* Links opened from other apps (meeting links, `mailto:`, web links) open in the account that's on screen.

### Links and extra tabs
* A link tapped in Teams or Outlook opens as a tab of the **same account** (same sign-in), named after the page. Its account's drop-up lists it under Teams and Outlook with a **×**; the bar above the page also has a ×, reload and *open in browser*.
* **New tab…** (in the drop-up or ⋮) opens an address, a search or a quick link in that account.
* An account keeps up to 10 link tabs (the oldest closes first); link tabs you haven't looked at for 45 minutes give their memory back and reload when you open them.
* Sign-in windows and Teams/Outlook pop-outs still open over the page, as before.

### Sending files
* **📎** in the bottom bar (shown while you type in a chat or email) → pick files → they're added to the message.
* **Share → WorkDeck** from any app → choose e.g. *CRAFTWW · Teams* → open the chat and tap its message box if it isn't open already.

### Calls
* **Incoming call:** the phone rings and shows *Incoming Teams call* (full-screen on the lock screen). Tap **Answer** (WorkDeck opens Teams and presses Accept for you — if not, tap Teams' green **Accept** button) or tap **Decline**.
* **During a call:** use the speaker button (bottom bar or the "Teams call in progress" notification) to switch **Speaker / Earpiece / Bluetooth**. Holding the phone to your ear with earpiece selected turns the screen off. The screen stays on otherwise.
* **Leaving the app during a call** shows it in a small picture-in-picture window; the call (and your microphone) keeps working.
* **Bluetooth earbuds / car:** connect them before or during the call — WorkDeck switches to them automatically.
* **In Teams' own device settings** (in a call: *More → Settings → Device settings*), you can also pick *Phone speaker (loud)*, *Phone earpiece* or *Bluetooth* as the speaker, and *Front/Back camera*.
* **Meeting links** from mail or other apps: choose **WorkDeck** when Android asks which app to open them with.

### Settings (⋮ → Settings)
**Accounts** (opens *Manage accounts*), *Check notification reliability*, **Instant notifications**, **notification sounds** (Teams message sound, Outlook mail sound, *Notification loudness* 100–400%), *Open links inside WorkDeck*, desktop width, *Keep running in background*, *Reliable mode* (keeps the processor awake for instant notifications — uses more battery, on by default), *Start after restart*, call alerts/ringing, default call audio, picture-in-picture, **Sign out of all accounts**. Everything that belongs to one account (type, apps, view, notifications, custom start pages) is in that account's settings.

## 5. Troubleshooting

| Problem | Fix |
|---|---|
| No / late notifications after a while | Fix anything the yellow bar (or ⋮ → Settings → *Check notification reliability*) reports. Keep *Instant notifications* and *Reliable mode* on. ⋮ → **Setup & permissions**: everything should say *Allowed ✓*; do the phone-maker step (Autostart, battery *Unrestricted*, lock WorkDeck in Recents; Samsung: Settings → Battery → *Never sleeping apps* → add WorkDeck). See [dontkillmyapp.com](https://dontkillmyapp.com) for your phone. |
| Teams shows messages as *Seen* / read that I haven't read | Update to 1.4.2 or later (see *What's new in 1.4.2*). Teams also marks the chat **on screen** as read while you look at it in WorkDeck. If you open WorkDeck only to check something else, the chat that was last open in Teams still counts, so leave Teams on *Activity* or the chat list. Or turn off *Seen* entirely in Teams → Settings → Privacy → *Read receipts*. Another device signed in to the same account (a PC with Teams open) also marks chats as read. |
| Outlook mail notifications missing | Open that account's Outlook once so it starts running; check the account's settings: *Keep running for notifications* and *Outlook notifications* on. Keep Outlook's folder list or message list on its **Inbox**. |
| OMC / ACXIOM / a new account shows *"please update Android System WebView"* | Separate sign-ins need a recent WebView. Update **Android System WebView** and **Google Chrome** in the Play Store, then ⋮ → Quit and reopen WorkDeck. The first account (CRAFTWW) keeps working meanwhile. |
| Two accounts show the same person | They can't share a sign-in (each has its own storage) — you signed in with the same email twice. Open the account's settings → *Sign out of this account* and sign in with the right email. |
| Call: others can't hear me | Setup must show *Microphone: Allowed ✓*. In the Teams call, open **More → Settings → Device settings** and pick *Automatic*, *Phone microphone* or your Bluetooth headset. |
| Bluetooth headset not used for the call | Connect it, then pick *Bluetooth: <name>* as microphone (or speaker) in Teams' device settings, or tap the speaker button in WorkDeck's bottom bar. If the headset can't do calls, WorkDeck falls back to the phone. |
| 📎 added nothing | Open the chat (or start a reply/new email) and tap its message box first; then tap 📎 again. |
| Notification sound too loud/quiet | ⋮ → Settings → *Notification loudness* (lift your finger to hear it), or pick another sound. |
| No sound / wrong speaker | Tap the speaker button in the bottom bar during the call. |
| "Your browser version isn't supported" / blank page | WorkDeck shows a prompt with **Update WebView / Update Chrome** buttons when Microsoft reports this. Update **Android System WebView** and **Google Chrome** in the Play Store, then ⋮ → Reload. (Teams only supports the latest few Chrome versions.) |
| Sign-in loops / wrong account | Account settings → **Sign out of this account** (or ⋮ → Settings → *Sign out of all accounts*), then sign in again. |
| "You can't get there from here – You must use Microsoft Edge" | Your company blocks **phone** browsers. Tap the 🖥/📱 button to use desktop view (or just wait: WorkDeck switches that app to a computer identity by itself and keeps the phone layout). If it still shows up in desktop view, the company only allows its managed Edge app — use *Open in Edge* or ask IT. |
| Company says device not allowed | Your organisation's policy (e.g. Intune / Conditional Access) may only allow approved apps. WorkDeck can't bypass that. |
| Text too small in desktop view | Zoom button → choose a smaller **Width** (e.g. 800px) or use **A+**. Or switch to mobile view. |

## 6. Honest limitations

* **Screen sharing from the phone** is not possible: Android WebView does not support sharing your screen (`getDisplayMedia`). You can still *see* others' shared screens.
* Background blur / video effects may be unavailable.
* Notifications come from the Teams/Outlook web pages staying connected in the background (Microsoft has no push service for third-party apps). That's why the background service and battery settings matter. Phones that force-kill apps can still delay them.
* Answering is done in Teams' own call screen; the *Answer* button opens it and tries to press Accept automatically.
* Microsoft can change their websites at any time; WorkDeck uses the real web apps, so it follows those changes.

## 7. What has been tested (and what hasn't)

**Automated, on real Android (emulators in GitHub Actions — Android 15, 14 and 12, the real Android System WebView):**
setup screen; both tabs load; keep-alive foreground service (with microphone + camera service types); Teams presents as desktop Chrome on Windows (user-agent, `navigator.platform`, client hints); the integration script is injected into Microsoft pages; the Teams service worker gets the notification shim; a web notification becomes an Android notification on the *Teams messages* channel; an incoming-call notification becomes a ringing call alert; WebRTC `getUserMedia` gets a live microphone track; the call is detected ("Teams call in progress" with speaker/earpiece buttons) and stays active with the app in the background; zoom buttons; the app stays alive 60 s in the background and after being swiped away from Recents, and the **same Teams page is still in memory** afterwards (no reload); the delivered release APK installs, runs and keeps its service. (These device tests found and fixed a real crash in the zoom *Fit* button.)

**Added in 1.1.0 and verified on the Android 14 emulator (real WebView):** Teams sees microphone + camera as allowed (WebView itself has no Permissions API), a named microphone, Front/Back camera and speaker outputs; the mic and camera open with those device ids; choosing *Phone earpiece* as Teams' speaker switches Android's call audio; a rising unread count without a site notification posts "N unread in Teams" (and removes it at 0); Teams' Accept/Decline call screen in the background rings and stops when it disappears.

**Added in 1.2.0 and verified on emulators (Android 15 with WebView 124, Android 14 with WebView 113, Android 12 with WebView 91):** the bottom bar shows **CRAFTWW, OMC, ACXIOM** and **+**, and the CRAFTWW drop-up lists its Teams and Outlook; **Outlook new mail** (a stand-in Inbox served at outlook.office.com, since the CI has no Microsoft account) — the Inbox unread count going up posts *"3 unread in Outlook"* on the *Outlook mail* channel naming the sender, and the notification goes away when the mail is read; opening OMC creates OMC's own WebViews in its **own profile**, and on Android 15 a sign-in cookie stored in CRAFTWW is **not visible to OMC** (separate sign-ins); on the older emulator WebViews (no profile support) OMC shows the *please update Android System WebView* page instead of sharing CRAFTWW's sign-in. All 1.1 checks (calls, mic/camera/speaker, notifications, background survival) still pass with the new account system.

**Added in 1.4.0 and verified on all three emulators (Android 15, 14, 12):** pages that aren't on screen run at full speed — measured with a 100 ms timer: 40 ticks in 4 s for a tab that isn't on screen, for every page with WorkDeck in the background, and with WorkDeck swiped away from Recents (before 1.4.0: 4–5 ticks, i.e. slowed down 10×, and worse after a few minutes) — while the page is told it's hidden and still gets its screen updates; the invisible background window is created; mail that arrives while Outlook reloads still raises a notification.

**Single-app editions 1.0.0, verified on all three emulators (Android 15, 14, 12), installed side by side with WorkDeck:**
* **Setup:** each of the four apps opens its own permissions screen. The Teams apps ask for microphone and camera; the Outlook apps don't.
* **Screen and identity:** only the page and the **Aa** control are on screen. Pages use mobile view (412 px wide). The Teams apps and OMC Outlook present a computer browser; CRAFTWW Outlook presents a phone browser. Each app's running notification names it ("OMC Teams is connected").
* **Text size:** **A+** makes text bigger (100% → 110%).
* **Calls, tested with a real two-way call inside the page:**
  * the call is detected from its connection, and Teams' saved microphone at call start is not taken as a choice;
  * the sound goes to a device of the phone, and the call-audio button appears and offers the phone's devices;
  * the call keeps going while Teams closes the microphone; it ends, and the button goes away, when the connection closes.
* **Links:** a link opens inside the app with a **×**, and Back closes it. An Outlook link in OMC Teams opens the **OMC Outlook** app.
* **Stability:** no crash, and the apps never stopped responding.
* **Not testable on the emulators:** the earpiece and Bluetooth, because the emulators have neither.
* **Also fixed along the way, in the code shared with WorkDeck:** a deadlock between the invisible background window and the screen that could make the app stop responding when it came back to the front.

**Single-app editions 1.0.1, verified on all three emulators (Android 15, 14, 12):** Teams' page failing with *net::ERR_FAILED* (on Android 14 and 15 it happened on its own, from Teams' service worker; Android reported neither an error nor a page load for it). The app spotted Android's error page, loaded Teams again, removed the service worker (the replacement worker was served and removed it), turned service workers off for Teams, then showed its own *Can't load this page* screen with **Retry** - and **Retry** brought Teams back. All other single-app checks passed as in 1.0.0. Known open item in WorkDeck itself (not the single-app editions): on Android 14/15 it occasionally stopped responding while waiting for the screen to draw; to be fixed when these fixes go into WorkDeck.

**Single-app editions 1.0.4 and 1.0.5, verified on all three emulators (Android 15, 14, 12), in OMC Teams:**
* Teams' page failing (*net::ERR_FAILED*) while the phone has no network (airplane mode): nothing is repaired or removed; right after the network is back, failures are taken for the network settling - no repair either; once it has settled the app loads Teams again by itself;
* the repair (with the network working) reloads, removes Teams' service worker and its caches only, and never turns service workers off; Teams' IndexedDB and local storage (a marker written before) are still there afterwards; the error screen's **Retry** brings Teams back;
* the page-side checks (Chromium): a service worker can always be registered, also with the old "off" setting of 1.0.1-1.0.4; unit checks for the settling time, for "browser not supported" with a current engine (start Teams afresh) or an old one (suggest a WebView update), and for the sign-in notes in the activity log.
* Note on the emulators: their engines (Chrome 91/113/124) are too old for today's Teams service worker, which fails every page it serves there; in current desktop Chromium it serves Teams' page fine (also with the app's notification shim). The two tests above therefore skip Teams' worker for their own requests.

**Single-app editions 1.0.3, verified on all three emulators (Android 15, 14, 12), in OMC Teams:**
* five chat notifications that mention a call (*"call"*, *"Call me"*, *"Can you call me later?"*, *"Missed call from Bob"*, *"calling you in 5 min"*), all marked important the way Teams marks chat notifications, rang **0** times and were shown as messages; a real *"Incoming call"* still rang;
* Teams' read receipt (*consumptionhorizon*, on a stand-in chat page) was **kept back** with the app in the background and with the app open while Teams showed its chat list with the last chat still selected - and **went through** to Microsoft (answer 401, the test isn't signed in) while a chat was on screen; also when Teams' service worker sends it;
* the page-side checks (Chromium): the chat list is recognised in any language, never while a call is on, never on the sign-in page or when joining a meeting; the microphone waits for the Bluetooth call link and stays open through Teams re-opening it.

**Not testable here:** Bluetooth itself - the emulators have no Bluetooth. Each step of a call (devices, call link up/down, which microphone records, where the sound plays) goes into the activity log; hold **Reload** in the **Aa** panel after a bad call to share it.

**Single-app editions 1.0.2, verified on all three emulators (Android 15, 14, 12), in OMC Outlook:**
* a page that heads for Microsoft's sign-out address with nobody touching the app is **not followed**, and Outlook is loaded again (the sign-out page is never contacted);
* the same from a hidden frame (how one Microsoft page signs the others out) is not carried out either, and doesn't cause a reload loop;
* after a real touch, the user's own sign-out **is** carried out, and the app then returns to Outlook's sign-in page instead of staying on *"You signed out of your account"*;
* the activity log on the phone recorded each of these (addresses without their parameters), and holding **Reload** opens Android's share sheet with it.

**Not testable here:** the real Microsoft 365 idle timeout itself (it needs a company account with that setting). The test imitates what it does - the page going to the sign-out address by itself. Whether that is what signs the user's account out, the activity log will show.

**Added in 1.4.2 and verified on all three emulators (Android 15, 14, 12):** while the user looks at Teams in WorkDeck, the chat is visible, focused and reported on screen (messages can be read). With WorkDeck in the background, and when a ringing call brings WorkDeck to the front (over the lock screen or after waking the screen), Teams is told it's hidden and unfocused, and no message is reported on screen, so nothing gets *Seen*. When the ringing stops, WorkDeck is no longer shown over the lock screen; once the phone is unlocked and touched, the chat counts as looked at again. All earlier checks still pass.

**Added in 1.4.1 and verified on all three emulators (Android 15, 14, 12):** when Outlook in mobile view gets the company sign-in page *"You can't get there from here — You must use Microsoft Edge"* (served to the real WebView as a stand-in, since the CI has no company account), WorkDeck switches that tab to a computer (Windows) identity, keeps the phone layout and loads Outlook again; WorkDeck's process never restarted during the test. All earlier checks still pass.

**Added in 1.3.0 and verified on all three emulators (Android 15, 14, 12):** a link opened in Teams appears as a new tab of the same account with its title bar and ×, the account's drop-up lists it (with its ×) next to Teams, Outlook, *New tab…* and settings, and × closes it and returns to Teams; tapping a message box shows the 📎 button; a file shared from another app (*Share → CRAFTWW · Teams*) lands in the message box exactly once with its content intact, and shared text is typed in; WorkDeck plays the message sound itself at 300% (+9.5 dB); Teams' microphone list offers *Automatic* and *Phone microphone* (Bluetooth/headset entries appear when one is connected); a speaker the phone doesn't have falls back to one it has. All 1.1/1.2 checks still pass. (Only the Android 12 emulator's 2021 WebView keeps failing Teams' call-screen check, because Teams shows its "browser not supported" page there.)

**Automated in Chromium:** 34 tests of the page-integration script (incl. attaching files by drop / paste / the page's file input, shared text, the file-picker fallback, Bluetooth/headset microphone choice routing the call), previously 29 tests (incl. the Outlook Inbox unread reader: folder pane, aria-label form, message-list fallback, first reading is a baseline, sender preview; notifications incl. clicks & service workers, permissions & device list, camera/speaker mapping, call-screen detection, unread preview, identity, viewport/zoom, badges, mic tracking, blob downloads, call buttons, token isolation) and 34 checks of the URL-routing / call-detection logic.

**Not tested (needs your phone and your Microsoft accounts):** signing in with real accounts (and two different companies at the same time), receiving real Teams/Outlook messages — in particular whether your Outlook's folder list shows the Inbox number the way WorkDeck reads it — attaching a file in a real Teams chat / Outlook email (the CI uses a stand-in message box that takes dropped files the way Teams and Outlook do), and a real two-person Teams call with sound on speaker/Bluetooth headset. Please try a short test call with a colleague first.

## 8. Privacy & security

* Everything stays on your phone. WorkDeck talks only to Microsoft's sites (and opens other links in your normal browser).
* No ads, no analytics, no trackers, no backups of your sign-in (Android backup is disabled).
* The page↔app bridge only accepts calls carrying a secret token that is injected **only** into Microsoft's own app & sign-in domains, so other websites (e.g. ads) can't post fake notifications or save files.

## 9. Updating

Install a newer WorkDeck APK over the old one — **you stay signed in**. This only works if the new APK is signed with the **same signing key** as the installed one; otherwise Android refuses and you'd have to uninstall (and sign in again). Keep the signing key (`workdeck-release.p12` + password) safe — see below.

---

## 10. For developers: build from source

### Option A — Android Studio (easiest)
1. Install [Android Studio](https://developer.android.com/studio).
2. *File → Open* → select this folder. Let it sync (it downloads Gradle and the Android SDK).
3. *Build → Build App Bundle(s) / APK(s) → Build APK(s)*. The APK is in `app/build/outputs/apk/`.

### Option B — command line
```bash
./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease      # signed with your key if configured (below), else the debug key
./gradlew :solo:assembleRelease  # the four single-app editions: solo/build/outputs/apk/<omc|craftww><Teams|Outlook>/release/
```
The single-app editions are the `solo` module: the same Java code, assets and resources as `app`, plus their own manifest (`solo/src/main/AndroidManifest.xml`) and small per-app resource overrides: `solo/src/<teams|outlook>` (icon, site) and `solo/src/<omc|craftww>` (name, account). The edition is selected at run time by `Edition.java` from those resources. Without Gradle: `scripts/build-solo-offline.sh [account app]`. The icon words are generated by `solo/tools/word_icon.py` (needs `fonttools`).

### Signing with your release key
Create `keystore.properties` in the project root (it is git-ignored — never commit it):
```properties
storeFile=/full/path/to/workdeck-release.p12
storePassword=YOUR_PASSWORD
keyAlias=workdeck
```
To sign updates that install over the provided APK, use the **same** `workdeck-release.p12`.

### GitHub Actions (automatic builds + real Android test)
Every push runs `.github/workflows/android.yml`:
1. builds debug + release APKs with Gradle and runs the logic tests;
2. boots an **Android 14 emulator** and runs `scripts/ci/emulator-test.sh`: setup flow, foreground service, the real Android WebView (identity, injected script, notification → Android notification, call alert, microphone/WebRTC + call detection in background, zoom, desktop/mobile switch), background survival, Recents removal, crash check — then smoke-tests `release/*.apk`.
APKs and screenshots are attached to each run (*Actions → run → Artifacts*).
To have CI sign release builds with your key, add repository secrets `WORKDECK_KEYSTORE_B64` (`base64 -w0 workdeck-release.p12`) and `WORKDECK_KS_PASS`.

### Option C — without Gradle
`scripts/build-offline.sh` builds and signs the APK using only `aapt2`, `javac`, D8 and apksig (see the script header for the inputs). `scripts/run-tests.sh` runs the JVM tests and the Chromium tests of the injected script (`tests/js/inject.test.js`, needs Node + Playwright).

### How it works (code map)
```
app/src/main/java/com/workdeck/app/
  web/BrowserTab.java      one long-lived WebView per site: settings, navigation policy, popups,
                           WebRTC permission grants, downloads, renderer-crash recovery
  web/TabManager.java      process-wide owner of every account's tabs and link tabs (outlives activities)
  web/Attachments.java     phone files being attached (read by the page in chunks through the bridge)
  Account.java / Accounts.java  the accounts, their per-account settings and WebView profiles
  web/UserAgents.java      desktop Chrome/Windows + Chrome-for-Android identities from the real engine version
  web/WebViewSupport.java  document-start scripts, UA client hints and per-account WebView profiles
                           (separate cookies/storage) via the WebView APK's support-library glue
  web/JsBridge.java        token-protected window.WorkDeckBridge used by the injected script
  web/SwShim.java          adds a notification shim to Microsoft service-worker scripts
  web/UrlRouter.java       which URLs are Teams / Outlook / Microsoft / external (pure Java, unit-tested)
  call/CallManager.java    call detection + speaker/earpiece/Bluetooth/wired routing, wake locks
  notify/Notifier.java     Android notifications, incoming-call alerts, downloads
  notify/SoundPlayer.java  chosen message/mail sound, played with a loudness boost
  service/KeepAliveService foreground service (special-use + microphone/camera types), boot restart
  ui/MainActivity.java     account drop-ups, bottom bar, zoom bar, popups, PiP, full-screen video
  ui/AccountsActivity.java manage accounts (add, rename, colour, order, per-account settings, sign out, delete)
  ui/DropUp.java           an account's drop-up (Teams, Outlook, link tabs with ×, New tab, settings)
  ui/ShareActivity.java    "Share → WorkDeck" from other apps
  ui/SetupActivity.java    first-run setup & permissions; ui/SettingsActivity.java settings
app/src/main/assets/workdeck/
  inject.js                document-start script: Notification API, desktop identity, viewport/zoom,
                           Badging API, Outlook Inbox unread count, blob downloads, mic tracking, call buttons,
                           microphone choice, attaching phone files, file-picker fallback
  sw-shim.js               forwards service-worker notifications to the page
```

### Why the two reference apps can't take calls
* **Desktop Browser (com.computer.shortkeyszz)** — a Flutter app (flutter_inappwebview) that only changes the user-agent. Its manifest has **no `RECORD_AUDIO`, `CAMERA`, `MODIFY_AUDIO_SETTINGS`, Bluetooth or `POST_NOTIFICATIONS`** permission, so Teams can never get the microphone and nothing can notify you.
* **FoxBox (tech.ula.foxbox_pro)** — runs a Linux distribution (proot, UserLAnd-based) and shows desktop Firefox through a VNC viewer. It also has **no `RECORD_AUDIO`**, and audio from a proot/VNC desktop doesn't reach Android's microphone/speaker routing, so calls can't work.

WorkDeck instead uses Android's native Chromium WebView (same engine as Chrome), grants WebRTC access properly, and handles Android audio routing, background execution and notifications natively.

## License
MIT. The tiny interfaces in `org/chromium/support_lib_boundary` mirror Chromium's public WebView support-library boundary (BSD-licensed).
