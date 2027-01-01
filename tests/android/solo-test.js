/*
 * Device test for the single-app editions (OMC Teams, OMC Outlook, CRAFTWW Teams,
 * CRAFTWW Outlook) on an Android emulator, over the WebView DevTools protocol + uiautomator.
 *
 *   node tests/android/solo-test.js OUT_DIR      (the apps must be installed already)
 *
 * Prints PASS/FAIL lines (also appended to OUT_DIR/../summary.txt); exit code 1 on failure.
 */
'use strict';
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || 'ci-out/solo';
fs.mkdirSync(OUT, { recursive: true });
const SUMMARY = path.join(path.dirname(OUT), 'summary.txt');
const APPS = {
  omcTeams: { pkg: 'com.workdeck.omc.teams', name: 'OMC Teams', teams: true },
  omcOutlook: { pkg: 'com.workdeck.omc.outlook', name: 'OMC Outlook', teams: false },
  craftwwTeams: { pkg: 'com.workdeck.craftww.teams', name: 'CRAFTWW Teams', teams: true },
  craftwwOutlook: { pkg: 'com.workdeck.craftww.outlook', name: 'CRAFTWW Outlook', teams: false },
};
const MAIN = 'com.workdeck.app.ui.MainActivity';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 }); } catch (e) { return String(e.stdout || '') + String(e.stderr || ''); } };
let failures = 0;
function check(what, ok, detail) {
  const line = (ok ? 'PASS  ' : 'FAIL  ') + '[solo] ' + what + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, ok ? 300 : 1200) : '');
  console.log(line);
  fs.appendFileSync(SUMMARY, line + '\n');
  if (!ok) failures++;
}
async function waitFor(fn, ms) { for (let t = 0; t < ms; t += 1000) { if (fn()) return true; await sleep(1000); } return fn(); }
const ui = (args) => sh(`python3 scripts/ci/ui.py ${args}`);
const texts = (name) => { dismiss(); const t = ui('texts'); fs.writeFileSync(path.join(OUT, name + '.txt'), t); return t; };
const shot = (name) => sh(`adb exec-out screencap -p > ${path.join(OUT, name + '.png')} && python3 scripts/ci/thumb.py ${path.join(OUT, name + '.png')} solo-${name} > ${path.join(OUT, name + '.thumb')}`);
const has = (label) => sh(`python3 scripts/ci/ui.py has "${label}" >/dev/null 2>&1 && echo YES`).includes('YES');
function dismiss() {
  for (let i = 0; i < 3; i++) {
    if (has("isn't responding")) ui(has('OMC isn') || has('CRAFTWW isn') || has('WorkDeck isn') ? 'tap "=Wait"' : 'tap "Close app"');
    else if (has('Please update Android System WebView')) {
      // Old emulator WebViews (Chrome 91 on Android 12) are too old for Teams: WorkDeck says so.
      if (!/tapped/.test(ui('tap "=CANCEL"'))) ui('tap "=Cancel"');
    }
    else return;
  }
}
const callLog = () => sh('adb logcat -d -s WorkDeck/Call');
const mainLog = () => sh('adb logcat -d -s WorkDeck/Main');
const topPackage = () => {
  const d = sh('adb shell dumpsys activity activities');
  const m = d.match(/topResumedActivity=ActivityRecord\{[^ ]+ [^ ]+ ([^/ ]+)\//) || d.match(/mResumedActivity: ActivityRecord\{[^ ]+ [^ ]+ ([^/ ]+)\//);
  return m ? m[1] : '';
};

// ---------------------------------------------------------------- DevTools
async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('DevTools connect timeout')), 10000);
    ws.onopen = () => { clearTimeout(t); res(); };
    ws.onerror = (e) => { clearTimeout(t); rej(e); };
  });
  let id = 0;
  const pending = new Map();
  const handlers = {};
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method && handlers[m.method]) handlers[m.method](m.params || {});
  };
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  return {
    send,
    on(method, fn) { handlers[method] = fn; },
    async eval(expr, timeoutMs, gesture) {
      const r = await Promise.race([
        send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: !!gesture }),
        sleep(timeoutMs || 30000).then(() => ({ result: { exceptionDetails: { exception: { description: 'timeout' } } } })),
      ]);
      if (!r.result) return { __error: JSON.stringify(r.error) };
      if (r.result.exceptionDetails) return { __error: r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description };
      return r.result.result.value;
    },
    close() { ws.close(); },
  };
}
let devPort = 9400;
async function pagesOf(pkg) {
  const pid = sh(`adb shell pidof ${pkg}`).trim().split(/\s+/)[0];
  if (!pid) return [];
  const m = sh('adb shell cat /proc/net/unix').match(new RegExp('@(webview_devtools_remote_' + pid + ')\\b'));
  if (!m) return [];
  for (let i = 0; i < 4; i++) {
    const port = devPort++;
    sh(`adb forward tcp:${port} localabstract:${m[1]}`);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(8000) })).json();
      return list.filter((p) => p.type === 'page');
    } catch (e) {
      sh(`adb forward --remove tcp:${port}`);
      await sleep(1500);
    }
  }
  return [];
}
/** The app's page whose URL matches (and has WorkDeck's script), connected. */
async function page(pkg, re, ms) {
  for (let t = 0; t < (ms || 30000); t += 3000) {
    const p = (await pagesOf(pkg)).find((x) => re.test(x.url || ''));
    if (p) {
      try {
        const c = await connect(p.webSocketDebuggerUrl);
        const ok = await c.eval('typeof window.__wdInstalled', 8000);
        if (ok === 'boolean') { c.url = p.url; return c; }
        c.close();
      } catch (e) { /* retry */ }
    }
    await sleep(3000);
  }
  return null;
}

// ---------------------------------------------------------------- steps
async function firstRun(key) {
  const app = APPS[key];
  sh(`adb shell am start -W -n ${app.pkg}/${MAIN}`);
  await sleep(5000);
  const t = texts(key + '-setup');
  shot(key + '-setup');
  check(`${app.name}: first launch shows its own permissions screen`, t.includes(app.name) && /Allow everything/.test(t), t.split('\n').slice(0, 4).join(' | '));
  check(`${app.name}: ${app.teams ? 'asks for microphone + camera (calls)' : 'no microphone / camera (no calls in Outlook)'}`,
    app.teams ? /Microphone/.test(t) && /Camera/.test(t) : !/Microphone/.test(t) && !/Camera/.test(t));
  ui(`tap "=Start ${app.name}" 6`);
  await sleep(9000);
}

async function mainScreen(key, expectWindows) {
  const app = APPS[key];
  const t = texts(key + '-main');
  shot(key + '-main');
  check(`${app.name}: only the page and the Aa control on screen (no bars, accounts or menus)`,
    /Text size and zoom/.test(t) && !/Switch desktop \/ mobile view/.test(t) && !/Add account/.test(t) && !/More options/.test(t),
    t.split('\n').filter((l) => /account|Switch|Text size|More/.test(l)).join(' | '));
  const p = await page(app.pkg, /microsoft|office|live\.com|outlook/i, 45000);
  if (!p) { check(false, `${app.name}: its page is reachable over DevTools`); return null; }
  const id = await p.eval(`({ ua: navigator.userAgent, w: window.innerWidth, url: location.href,
      unsupported: /browser version isn.t supported|browser isn.t supported/i.test(document.body ? document.body.innerText : '') })`, 10000);
  console.log('  ' + JSON.stringify(id));
  if (id && id.unsupported) {
    // Teams' own "browser not supported" page (old emulator WebView) has no mobile layout at all.
    console.log(`  NOTE: ${app.name}: Microsoft shows its "browser not supported" page on this old emulator WebView - layout check skipped`);
  } else {
    check(`${app.name}: mobile view (phone-width layout)`, id && id.w > 0 && id.w < 700, id && id.w);
  }
  check(`${app.name}: presents ${expectWindows ? 'a computer browser (Windows)' : 'a phone browser (Android)'}`,
    id && (expectWindows ? /Windows NT/.test(id.ua) : /Android/.test(id.ua) && !/Windows/.test(id.ua)), id && id.ua.slice(0, 70));
  const notif = sh('adb shell dumpsys notification --noredact');
  check(`${app.name}: its running notification names it ("${app.name} is connected")`, notif.includes(`${app.name} is connected`));
  return p;
}

async function textSize(key) {
  const app = APPS[key];
  ui('tap "Text size and zoom"');
  await sleep(1500);
  let t = texts(key + '-zoom');
  const before = (t.match(/(\d+)%/) || [])[1];
  ui('tap "=A+"');
  await sleep(1200);
  t = texts(key + '-zoom2');
  const after = (t.match(/(\d+)%/) || [])[1];
  shot(key + '-zoom');
  check(`${app.name}: Aa opens text size / zoom; A+ makes text bigger`, before && after && Number(after) > Number(before), [before, after]);
  ui('tap "=A\u2212"');
  await sleep(800);
  ui('tap "Text size and zoom"');
  await sleep(800);
}

const CALL = `(async () => {
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const connectPair = async (a, b) => {
    a.onicecandidate = (e) => e.candidate && b.addIceCandidate(e.candidate);
    b.onicecandidate = (e) => e.candidate && a.addIceCandidate(e.candidate);
    const o = await a.createOffer(); await a.setLocalDescription(o); await b.setRemoteDescription(o);
    const an = await b.createAnswer(); await b.setLocalDescription(an); await a.setRemoteDescription(an);
    for (let i = 0; i < 60 && a.connectionState !== 'connected'; i++) await wait(100);
  };
  // Teams re-applies its saved microphone when a call starts.
  window.__ciMic = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: 'wd-mic-phone' } } });
  window.__ciA = new RTCPeerConnection(); window.__ciB = new RTCPeerConnection();
  window.__ciA.addTrack(window.__ciMic.getAudioTracks()[0], window.__ciMic);
  window.__ciB.addTransceiver('audio', { direction: 'recvonly' });
  await connectPair(window.__ciA, window.__ciB);
  return window.__ciA.connectionState;
})()`;

async function calls(key, p) {
  const app = APPS[key];
  sh('adb logcat -c');
  const st = await p.eval(CALL, 30000);
  console.log('  call connection: ' + JSON.stringify(st));
  const started = await waitFor(() => /inCall=true/.test(callLog()), 12000);
  const log = callLog();
  check(`${app.name}: a call (connection sending the microphone) is detected`, started && /call connections 1/.test(log),
    log.split('\n').filter((l) => /inCall|connections/.test(l)).slice(-3).join(' | '));
  check(`${app.name}: Teams' saved microphone at call start is not taken as the user's choice`, /page microphone phone \(saved preference, not applied\)/.test(log),
    (log.match(/page microphone[^\n]*/) || [''])[0]);
  check(`${app.name}: call audio goes to a device of this phone`, /route=(SPEAKER|EARPIECE|BLUETOOTH|WIRED)/.test(log), (log.match(/route=\w+/g) || []).slice(-1)[0]);
  await sleep(1500);
  const t = texts(key + '-incall');
  shot(key + '-incall');
  check(`${app.name}: during a call a button shows where the sound comes from`, /Call audio: tap to choose/.test(t) && /\n(Speaker|Earpiece|Bluetooth|Headset)\n/.test('\n' + t + '\n'));
  ui('tap "Call audio: tap to choose"');
  await sleep(1500);
  const chooser = texts(key + '-route-chooser');
  check(`${app.name}: tapping it offers the call's audio devices`, /Speaker/.test(chooser), chooser.split('\n').slice(0, 6).join(' | '));
  sh('adb shell input keyevent KEYCODE_BACK');
  await sleep(800);
  // Teams closes the microphone (e.g. switching devices): the call - and its audio device - go on.
  sh('adb logcat -c');
  await p.eval(`window.__ciMic.getTracks().forEach((t) => t.stop()), 'ok'`, 8000);
  await sleep(7000);
  check(`${app.name}: the call goes on while Teams closes the microphone`, !/inCall=false/.test(callLog()));
  await p.eval(`window.__ciA.close(), window.__ciB.close(), 'ok'`, 8000);
  const ended = await waitFor(() => /inCall=false/.test(callLog()), 12000);
  check(`${app.name}: the call ends when the connection closes`, ended);
  await sleep(1500);
  const after = texts(key + '-aftercall');
  check(`${app.name}: the call-audio button goes away after the call`, !/Call audio: tap to choose/.test(after));
}

// A chat message that says "call" must never ring; Teams' real incoming call does.
// Teams' read receipt ("Seen") is kept back while nobody can be reading.
async function messagesAndReceipts(key, p) {
  const app = APPS[key];
  const mine = () => sh('adb shell dumpsys notification --noredact').split('NotificationRecord').filter((r) => r.includes('pkg=' + app.pkg));
  const callAlert = (who) => mine().some((r) => r.includes(who) && r.includes('channel=calls'));
  sh('adb shell input keyevent KEYCODE_HOME');
  await sleep(2500);
  sh('adb logcat -c');
  // Teams marks chat notifications "requireInteraction"; the old rule rang for any "call" then.
  await p.eval(`['call', 'Call me', 'Can you call me later?', 'Missed call from Bob', 'calling you in 5 min']
      .forEach((t, i) => new Notification('CI Chatter ' + i, { body: t, requireInteraction: true, tag: 'ci-chat-' + i })), 'ok'`, 8000);
  await sleep(5000);
  const rang = mine().filter((r) => r.includes('CI Chatter') && r.includes('channel=calls')).length;
  const asMessages = mine().filter((r) => r.includes('CI Chatter') && r.includes('channel=teams_messages')).length;
  check(`${app.name}: chat messages that mention a call ("call", "Call me", "Missed call from ...") don't ring`, rang === 0 && asMessages === 5,
    'rang ' + rang + ', shown as messages ' + asMessages);
  await p.eval(`window.__ciRealCall = new Notification('CI Real Caller', { body: 'Incoming call', requireInteraction: true }), 'ok'`, 8000);
  const rings = await waitFor(() => callAlert('CI Real Caller'), 10000);
  check(`${app.name}: a real incoming call still rings`, rings);
  await p.eval(`window.__ciRealCall.close(), 'ok'`, 8000);
  await waitFor(() => !callAlert('CI Real Caller'), 8000);

  // Read receipts ("Seen"), on a stand-in Teams chat page: Teams' real page here is its
  // sign-in page or, on old engines (Android 12's WebView 91), its "unsupported browser"
  // page, which may block requests itself.
  const CHAT = 'https://teams.microsoft.com/wd-ci-receipts';
  const chatHtml = (withChat) => `<!doctype html><html><head><title>Chat | Microsoft Teams</title></head><body style="margin:0">
    <div role="tree" aria-label="Chats" style="${withChat ? 'display:none' : ''}">
      <div role="treeitem" aria-selected="true" style="height:64px">CI Alice</div><div role="treeitem" style="height:64px">CI Bob</div></div>
    <div id="wdci-${withChat ? 'chat' : 'list'}" style="${withChat ? '' : 'display:none'}">
      <div data-tid="message-pane-list-viewport" style="height:300px">CI Alice: hello</div>
      <div data-tid="ckeditor" contenteditable="true" aria-label="Type a message" style="height:80px;border:1px solid #888"></div></div>
    </body></html>`;
  const before = String(await p.eval('location.href', 4000));
  await p.send('Fetch.enable', { patterns: [{ urlPattern: CHAT + '*', requestStage: 'Request' }] });
  p.on('Fetch.requestPaused', (e) => p.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
    body: Buffer.from(chatHtml(!/[?&]list\b/.test(e.request.url))).toString('base64') }));
  const standIn = async (which) => {
    await p.send('Page.navigate', { url: CHAT + '?' + which });
    for (let i = 0; i < 15; i++) {
      await sleep(1000);
      const st = String(await p.eval(`location.search + '|' + document.readyState + '|' + !!document.getElementById('wdci-${which === 'list' ? 'list' : 'chat'}')`, 4000));
      if (st === '?' + which + '|complete|true') return true;
    }
    return false;
  };
  const receipt = `fetch('https://teams.microsoft.com/api/chatsvc/emea/v1/users/ME/conversations/19%3Aci%40unq.gbl.spaces/properties?name=consumptionhorizon',
      { method: 'POST', body: '{"consumptionhorizon":"1;2;3"}', credentials: 'include' })
      .then((r) => r.status + ':' + r.headers.get('content-type')).catch((e) => 'error ' + e)`;
  const eventLines = () => sh('adb logcat -d -s WorkDeck/Events').split('\n').filter((l) => /WorkDeck\/Events/.test(l))
    .map((l) => l.replace(/^.*WorkDeck\/Events: /, ''));
  // 1. WorkDeck isn't on screen (a chat open in the page): kept back (answered here, never sent).
  const loaded = await standIn('chat');
  sh('adb logcat -c');
  const held = await p.eval(receipt, 15000);
  const heldAt = Date.now();
  const heldLog = eventLines().join(' | ');
  check(`${app.name}: Teams' read receipt is kept back while the app isn't on screen (no "Seen")`,
    loaded && /^200:application\/json/.test(String(held)) && /kept Teams' read receipt back \(not on screen\)/.test(heldLog),
    (loaded ? '' : 'stand-in chat not loaded || ') + String(held) + ' || top: ' + topPackage() + ' || log: ' + eventLines().slice(-4).join(' | '));
  // 2. Back in front (the user interacting - a key press, nothing on the page is tapped), a
  // chat on screen: it goes through to Teams.
  sh(`adb shell am start -W -n ${app.pkg}/${MAIN}`);
  await sleep(3000);
  sh('adb shell input keyevent KEYCODE_SHIFT_LEFT');
  await sleep(800);
  sh('adb logcat -c');
  const passed = await p.eval(receipt, 15000);
  check(`${app.name}: ...and goes through while the user looks at a chat`, !/kept Teams' read receipt back/.test(eventLines().join('\n')),
    String(passed));
  // 3. In front, but Teams shows its chat list (in the phone layout the last chat stays
  // selected and Teams treats it as open): a new message must not be "Seen" - kept back.
  const listLoaded = await standIn('list');
  await sleep(Math.max(2500, 11000 - (Date.now() - heldAt))); // the list is recognised; one log line per 10 s
  sh('adb logcat -c');
  const onList = await p.eval(receipt, 15000);
  const listLog = eventLines().join(' | ');
  check(`${app.name}: ...and is kept back while the chat list is on screen (the last chat stays selected)`,
    listLoaded && /^200:application\/json/.test(String(onList)) && /kept Teams' read receipt back \(chat list on screen/.test(listLog),
    (listLoaded ? '' : 'stand-in list not loaded || ') + String(onList) + ' || top: ' + topPackage() + ' || log: ' + eventLines().slice(-4).join(' | '));
  await p.send('Fetch.disable');
  if (/^https:/.test(before)) await p.send('Page.navigate', { url: before });
  await sleep(3000);
}

async function links(key, p) {
  const app = APPS[key];
  const click = (url) => `(() => { const a = document.createElement('a'); a.href = '${url}'; a.target = '_blank'; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove(); return 'ok'; })()`;
  await p.eval(click('https://example.com/'), 8000, true);
  await sleep(6000);
  let t = texts(key + '-link');
  shot(key + '-link');
  check(`${app.name}: a link opens inside the app (same sign-in) with a × to close it`, /Close this tab/.test(t) && /example\.com/.test(t),
    t.split('\n').filter((l) => /Close|example/.test(l)).join(' | '));
  sh('adb shell input keyevent KEYCODE_BACK');
  await sleep(2500);
  t = texts(key + '-link-closed');
  check(`${app.name}: back closes the link and returns to ${app.teams ? 'Teams' : 'Outlook'}`, !/Close this tab/.test(t));
}

// Teams' stored data (IndexedDB, local storage) - where Microsoft's sign-in library keeps
// its keys and Teams its session - on a stand-in page at Teams' address: write a marker,
// or read it back.
const STORE_PAGE = 'https://teams.microsoft.com/wd-ci-store';
async function storedMarker(p, write) {
  await p.send('Fetch.enable', { patterns: [{ urlPattern: STORE_PAGE + '*', requestStage: 'Request' }] });
  p.on('Fetch.requestPaused', (e) => p.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
    body: Buffer.from('<!doctype html><title>Stand-in Teams</title><body>stand-in Teams page</body>').toString('base64') }));
  await p.send('Page.navigate', { url: STORE_PAGE });
  let loaded = false;
  for (let i = 0; i < 15 && !loaded; i++) {
    await sleep(1000);
    loaded = /wd-ci-store\|complete/.test(String(await p.eval('location.href + "|" + document.readyState', 4000)));
  }
  const r = !loaded ? 'stand-in page not loaded' : await p.eval(`new Promise((res) => {
      const req = indexedDB.open('wdci', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('s');
      req.onerror = () => res('idb error ' + req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('s', 'readwrite'), st = tx.objectStore('s');
        ${write ? "st.put('kept', 'marker'); localStorage.setItem('wdci', 'kept');" : ''}
        const g = st.get('marker');
        tx.oncomplete = () => res('idb:' + g.result + ' ls:' + localStorage.getItem('wdci'));
        tx.onerror = () => res('idb transaction error');
      };
    })`, 10000);
  await p.send('Fetch.disable');
  return typeof r === 'string' ? r : JSON.stringify(r);
}

// net::ERR_FAILED while the phone has no network - what Doze, battery saver or no signal
// do to an app in the background (through Teams' service worker the failure is the generic
// ERR_FAILED): nothing is repaired or removed, and the page is loaded again by itself once
// the network is back and has settled. (Before 1.0.4 this went through the repair steps -
// which also deleted Teams' stored data - and turned its service worker off for good; 1.0.4
// still repaired while a network that had just come back was settling, and its last step
// turned Teams' service worker off, so the new Teams said "browser not supported".)
async function offlineFailure(p) {
  const pid = sh(`adb shell pidof ${APPS.omcTeams.pkg}`).trim().split(/\s+/)[0];
  // OMC Teams' own log lines only (WorkDeck runs alongside with the same log tags).
  const mine = (tags) => sh(`adb logcat -d -v time -s ${tags}`).split('\n')
    .filter((l) => pid && new RegExp('\\(\\s*' + pid + '\\)').test(l));
  const events = () => mine('WorkDeck/Events').map((l) => l.replace(/^.*WorkDeck\/Events\(\s*\d+\): /, ''));
  const tab = () => mine('WorkDeck/Tab').join('\n');
  await p.send('Network.enable');
  await p.send('Network.setBypassServiceWorker', { bypass: true }); // see selfHeal
  sh('adb logcat -c');
  const radios = (on) => {
    sh(`adb shell cmd connectivity airplane-mode ${on ? 'disable' : 'enable'}`);
    sh(`adb shell svc wifi ${on ? 'enable' : 'disable'}`);
    sh(`adb shell svc data ${on ? 'enable' : 'disable'}`);
  };
  radios(false);
  await sleep(6000);
  let failing = true;
  await p.send('Fetch.enable', { patterns: [{ urlPattern: 'https://teams.microsoft.com/*', requestStage: 'Request' }] });
  p.on('Fetch.requestPaused', (e) => {
    if (failing && e.resourceType === 'Document') p.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'Failed' });
    else p.send('Fetch.continueRequest', { requestId: e.requestId });
  });
  await p.send('Page.navigate', { url: 'https://teams.microsoft.com/v2/' });
  const noted = await waitFor(() => events().some((l) => /while the phone had no network/.test(l)), 25000);
  await sleep(8000); // time for any (wrong) repair step to show up
  const ev = events();
  check('Teams page fails (net::ERR_FAILED) while the phone has no network: nothing is repaired or removed',
    noted && !/removed https:\/\/teams\.microsoft\.com's service worker/.test(tab()) && !/service workers off/.test(tab())
      && !ev.some((l) => /\(attempt \d\)/.test(l)),
    ev.slice(-4).join(' | ') + ' || network: ' + sh('adb shell dumpsys connectivity').split('\n').filter((l) => /Active default network/.test(l)).join(' '));
  // The network comes back - and Teams' page still fails for a few seconds, as while a
  // network settles (after a restart, Wi-Fi to mobile data): no repair either.
  radios(true);
  const settling = await waitFor(() => events().some((l) => /while the network was still connecting/.test(l)), 25000);
  failing = false;
  const ev2 = events(); // still within the settling time (30 s after the last network change)
  check('...right after the network is back, failures are the network settling: no repair either',
    settling && !ev2.some((l) => /\(attempt \d\)/.test(l)) && !/removed https:\/\/teams\.microsoft\.com's service worker/.test(tab()),
    ev2.slice(-4).join(' | '));
  // Once it has settled, the app loads the page again by itself. (Whether the emulator's
  // network works by then is up to the emulator - its Wi-Fi often has no internet for a
  // while after airplane mode.)
  const reloads = () => (tab().match(/loading again https:\/\/teams\.microsoft\.com/g) || []).length;
  const before = reloads();
  const retried = await waitFor(() => reloads() > before, 60000);
  await p.send('Fetch.disable');
  const timeline = mine('WorkDeck/Net WorkDeck/Tab WorkDeck/Events').filter((l) => /a1\|teams|network/.test(l)).slice(-24);
  check('...and Teams is loaded again by itself once the network has settled', retried,
    timeline.slice(-6).map((l) => l.slice(6, 120)).join(' / '));
  console.log('  NOTE: OMC Teams after the network came back:\n    ' + timeline.map((l) => l.slice(6, 200)).join('\n    '));
}

// Teams' page failing with net::ERR_FAILED (seen right after a fresh sign-in) with the
// network working: the app reloads, then removes the site's service worker (and its
// caches - nothing else: the site's stored data and cookies, i.e. its sign-in, stay) and
// loads again, and only then shows its own error screen with Retry - which works once the
// page loads again.
async function selfHeal(p) {
  // The emulators' engines (Chrome 91/113/124) are too old for today's Teams service worker:
  // it fails every page it serves there (on current engines it works). These checks are
  // about what the app does, so the test's own requests skip Teams' worker.
  await p.send('Network.enable');
  await p.send('Network.setBypassServiceWorker', { bypass: true });
  const wrote = await storedMarker(p, true);
  // Back on Teams' own page first: for a page that fails to load, newer engines report the
  // last page that did load - the repair reloads that one.
  await p.send('Page.navigate', { url: 'https://teams.microsoft.com/v2/' });
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    const at = String(await p.eval('location.href + "|" + document.readyState', 3000));
    if (/^https:\/\/(teams\.microsoft\.com\/v2|login\.)[^|]*\|complete$/.test(at)) break;
  }
  await sleep(3000);
  sh('adb logcat -c');
  let failing = true;
  await p.send('Fetch.enable', { patterns: [{ urlPattern: 'https://teams.microsoft.com/*', requestStage: 'Request' }] });
  const documents = []; // what the test did with each Teams page request (diagnostics)
  p.on('Fetch.requestPaused', (e) => {
    const fail = failing && e.resourceType === 'Document';
    if (e.resourceType === 'Document') documents.push((fail ? 'failed ' : 'let through ') + e.request.url.replace(/[?#].*/, '').slice(0, 50));
    if (fail) p.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'Failed' });
    else p.send('Fetch.continueRequest', { requestId: e.requestId });
  });
  await p.send('Page.navigate', { url: 'https://teams.microsoft.com/v2/' });
  const healed = await waitFor(() => /removed https:\/\/teams\.microsoft\.com's service worker/.test(sh('adb logcat -d -s WorkDeck/Tab')), 40000);
  const log = sh('adb logcat -d -s WorkDeck/Tab');
  check('Teams page fails (net::ERR_FAILED): the app reloads, then removes Teams\' service worker by itself',
    /ERR_FAILED loading https:\/\/teams\.microsoft\.com\/v2\/ \(attempt \d\)/.test(log) && healed,
    log.split('\n').filter((l) => /attempt|removed|page (started|finished|check)|error page/.test(l))
      .map((l) => l.replace(/^.*WorkDeck\/Tab: /, '')).slice(0, 14).join(' | ')
      + ' || page: ' + JSON.stringify(await p.eval('location.href + " / " + document.title', 4000))
      + ' || test: ' + documents.join(', '));
  const stillFailing = await waitFor(() => /\(attempt 3\)/.test(sh('adb logcat -d -s WorkDeck/Tab')), 30000);
  check('failing again: loaded once more - and Teams\' service worker is never turned off (the new Teams says "browser not supported" without one)',
    stillFailing && !/service workers off/.test(sh('adb logcat -d -s WorkDeck/Tab')));
  const sw = sh('adb logcat -d -s WorkDeck/SwShim').split('\n').filter((l) => /replaced/.test(l));
  console.log('  NOTE: Teams\' service worker replaced by the remover ' + sw.length + ' time(s)');
  await waitFor(() => /Can.t load this page/.test(texts('omcTeams-erroring')), 25000);
  let t = texts('omcTeams-error');
  shot('omcTeams-error');
  check('still failing after that: the app\'s own error screen with Retry (not a dead end)', /Can.t load this page/.test(t) && /ERR_FAILED/.test(t) && /\nRetry\n/i.test('\n' + t + '\n'),
    t.split('\n').slice(0, 5).join(' | '));
  // Teams works again (the test stops failing its page), then the user taps Retry.
  failing = false;
  const before = documents.length;
  await p.send('Fetch.disable');
  sh('adb logcat -c');
  // Older Android shows button labels in capitals.
  ui(/\nRETRY\n/.test('\n' + t + '\n') ? 'tap "=RETRY"' : 'tap "=Retry"');
  const loaded = (x) => !/Can.t load this page|Webpage not available/.test(x);
  await waitFor(() => loaded(texts('omcTeams-retrying')), 25000);
  t = texts('omcTeams-retried');
  const ok = loaded(t);
  check('Retry loads Teams again once it works', ok, t.split('\n').slice(0, 3).join(' | ') + (ok ? '' : ' || app: '
    + sh('adb logcat -d -s WorkDeck/Tab').split('\n').filter((l) => /a1\|teams/.test(l)).map((l) => l.replace(/^.*WorkDeck\/Tab: a1\|teams: /, '').slice(0, 90)).slice(-8).join(' / ')
    + ' || page: ' + JSON.stringify(await p.eval('location.href + " / " + document.title + " / " + document.readyState', 4000))
    + ' || test: ' + documents.slice(0, before).length + ' failed before Retry; after: ' + (documents.slice(before).join(', ') || 'none')));
  // Through all of it, Teams' stored data stayed (before 1.0.4 the repair deleted its
  // IndexedDB - with Microsoft's sign-in library's keys in it).
  const kept = await storedMarker(p, false);
  check('Teams\' stored data (IndexedDB, local storage) is still there after the repair - its sign-in isn\'t wiped',
    /idb:kept ls:kept/.test(wrote) && /idb:kept ls:kept/.test(kept), 'before: ' + wrote + ' / after: ' + kept);
  await p.send('Page.navigate', { url: 'https://teams.microsoft.com/v2/' });
  await sleep(4000);
  await p.send('Network.setBypassServiceWorker', { bypass: false });
}

async function siblingLink(p) {
  // An Outlook link in OMC Teams opens in the OMC Outlook app (same account).
  await p.eval(`(() => { const a = document.createElement('a'); a.href = 'https://outlook.office.com/mail/'; a.target = '_blank';
      document.body.appendChild(a); a.click(); a.remove(); return 'ok'; })()`, 8000, true);
  const opened = await waitFor(() => topPackage() === APPS.omcOutlook.pkg, 10000);
  shot('sibling');
  check('OMC Teams: an Outlook link opens in the OMC Outlook app', opened, topPackage());
}

// Outlook left untouched for hours can sign the account out by itself (Microsoft 365's idle
// session timeout): the app must not follow a sign-out nobody asked for, but the user's own
// "Sign out" has to work - and must not end on Microsoft's dead-end "You signed out" page.
async function signOut(key, p) {
  const app = APPS[key];
  const events = () => sh('adb logcat -d -s WorkDeck/Events');
  const STAND_IN = 'https://outlook.office.com/mail/wd-ci-signout';
  const SIGN_OUT = 'https://login.microsoftonline.com/common/oauth2/v2.0/logout';
  await p.send('Fetch.enable', { patterns: [{ urlPattern: STAND_IN + '*', requestStage: 'Request' }] });
  p.on('Fetch.requestPaused', (e) => p.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'text/html' }],
    body: Buffer.from('<!doctype html><title>Stand-in Outlook</title><body><h1>stand-in inbox</h1></body>').toString('base64') }));
  const standIn = async () => {
    await p.send('Page.navigate', { url: STAND_IN });
    // Loaded completely (the address changes before the page's body exists).
    for (let i = 0; i < 15; i++) {
      if (/wd-ci-signout\|complete\|true/.test(String(await p.eval('location.href + "|" + document.readyState + "|" + !!document.body', 4000)))) return true;
      await sleep(1000);
    }
    return false;
  };
  const href = async () => String(await p.eval('location.href', 4000));

  // 1. Nobody touched the app for a while; the page goes to Microsoft's sign-out by itself.
  sh('adb logcat -c');
  check(`${app.name}: stand-in Outlook page loaded for the sign-out test`, await standIn(), await href());
  await p.eval(`setTimeout(() => { location.href = ${JSON.stringify(SIGN_OUT)}; }, 300); 'ok'`, 4000);
  const refused = await waitFor(() => /tried to sign out by itself \(page.*not carried out, loading Outlook again/.test(events()), 15000);
  check(`${app.name}: a sign-out nobody asked for is not carried out`, refused,
    events().split('\n').filter((l) => /sign/.test(l)).map((l) => l.replace(/^.*WorkDeck\/Events: /, '')).join(' | '));
  let back = false;
  for (let i = 0; i < 20 && !back; i++) { await sleep(1000); const u = await href(); back = !/logout|wd-ci-signout/.test(u) && /^https:/.test(u); }
  check(`${app.name}: ...and Outlook is loaded again instead (never Microsoft's sign-out page)`, back, await href());

  // 2. The same from a hidden frame (how one Microsoft page signs the others out).
  sh('adb logcat -c');
  await standIn();
  const framed = await p.eval(`(() => { const f = document.createElement('iframe'); f.id = 'so'; f.src = ${JSON.stringify(SIGN_OUT)}; document.body.appendChild(f); return 'frame added'; })()`, 4000);
  const refusedFrame = await waitFor(() => /tried to sign out by itself \(in the background.*not carried out/.test(events()), 15000);
  check(`${app.name}: a sign-out from a hidden frame is not carried out either`, refusedFrame,
    JSON.stringify(framed) + ' || ' + events().split('\n').filter((l) => /sign/.test(l)).map((l) => l.replace(/^.*WorkDeck\/Events: /, '')).join(' | '));
  check(`${app.name}: ...without loading the page again in a loop`, /loaded again only/.test(events()) && /wd-ci-signout/.test(await href()), await href());

  // 3. The user taps (a real touch) and signs out: carried out, then back to Outlook's sign-in page.
  sh('adb logcat -c');
  await standIn();
  sh('adb shell input tap 400 900');
  await sleep(700);
  await p.eval(`location.href = ${JSON.stringify(SIGN_OUT)}; 'ok'`, 4000, true);
  const allowed = await waitFor(() => /sign-out by the user/.test(events()), 15000);
  check(`${app.name}: the user's own sign-out is carried out`, allowed && !/tried to sign out by itself/.test(events()),
    events().split('\n').filter((l) => /sign/.test(l)).map((l) => l.replace(/^.*WorkDeck\/Events: /, '')).join(' | '));
  const left = await waitFor(() => /signed out; back to Outlook/.test(events()), 30000);
  let onSignIn = false;
  for (let i = 0; i < 20 && !onSignIn; i++) { await sleep(1000); const u = await href(); onSignIn = !/logout|wd-ci-signout/.test(u) && /^https:/.test(u); }
  shot(key + '-after-signout');
  check(`${app.name}: after signing out the app returns to Outlook's sign-in page (no dead end)`, left && onSignIn, await href());
  await p.send('Fetch.disable');

  // 4. The activity log on the phone has it all, and holding Reload shares it.
  const diary = sh(`adb shell run-as ${app.pkg} cat files/events.log`);
  check(`${app.name}: the activity log on the phone recorded it (no page parameters)`,
    /app started/.test(diary) && /tried to sign out by itself/.test(diary) && /sign-out by the user/.test(diary) && !/[?]/.test(diary.replace(/\(.*?\)/g, '')),
    diary.split('\n').slice(-6).join(' | '));
  ui('tap "=Text size and zoom"');
  await sleep(800);
  ui('hold "=Reload"');
  await sleep(2500);
  const chooser = ui('texts');
  shot(key + '-share-log');
  // Android's share sheet shows the text being shared: the log's heading (app, phone, engine).
  check(`${app.name}: holding Reload offers to share the activity log`,
    new RegExp(app.name + ' \\d+\\.\\d+\\.\\d+ \\(' + app.pkg.replace(/\./g, '\\.') + '\\)').test(chooser) && /Times are the phone's local time/.test(chooser),
    chooser.split('\n').slice(0, 4).join(' | '));
  sh('adb shell input keyevent KEYCODE_BACK');
  await sleep(1200);
}

(async () => {
  for (const key of ['omcTeams', 'omcOutlook', 'craftwwOutlook', 'craftwwTeams']) await firstRun(key);

  // OMC Teams: the full set.
  sh(`adb shell am start -W -n ${APPS.omcTeams.pkg}/${MAIN}`);
  await sleep(4000);
  let p = await mainScreen('omcTeams', true);
  await textSize('omcTeams');
  if (p) {
    await calls('omcTeams', p);
    await messagesAndReceipts('omcTeams', p);
    await links('omcTeams', p);
    await selfHeal(p);
    await siblingLink(p);
    p.close();
  }

  // OMC Outlook: computer identity (OMC blocks phone browsers), phone layout.
  sh(`adb shell am start -W -n ${APPS.omcOutlook.pkg}/${MAIN}`);
  await sleep(4000);
  p = await mainScreen('omcOutlook', true);
  if (p) {
    await signOut('omcOutlook', p);
    p.close();
  }

  // CRAFTWW Outlook: a phone browser (switches by itself if a policy blocks it).
  sh(`adb shell am start -W -n ${APPS.craftwwOutlook.pkg}/${MAIN}`);
  await sleep(4000);
  p = await mainScreen('craftwwOutlook', false);
  if (p) p.close();

  // CRAFTWW Teams: its own app, own sign-in.
  sh(`adb shell am start -W -n ${APPS.craftwwTeams.pkg}/${MAIN}`);
  await sleep(4000);
  p = await mainScreen('craftwwTeams', true);
  if (p) p.close();

  const running = Object.values(APPS).filter((a) => sh(`adb shell pidof ${a.pkg}`).trim()).length;
  check('all four apps run side by side (and next to WorkDeck)', running === 4 && !!sh('adb shell pidof com.workdeck.app').trim(), running);

  // Last of all - the emulator's network keeps changing for a while after airplane mode,
  // and nothing after this needs it: OMC Teams without network.
  sh(`adb shell am start -W -n ${APPS.omcTeams.pkg}/${MAIN}`);
  await sleep(4000);
  p = await page(APPS.omcTeams.pkg, /^https:\/\//, 20000);
  if (!p) {
    const raw = (await pagesOf(APPS.omcTeams.pkg))[0];
    if (raw) p = await connect(raw.webSocketDebuggerUrl).catch(() => null);
  }
  if (p) {
    await offlineFailure(p);
    p.close();
  } else {
    check('OMC Teams page reachable for the no-network test', false);
  }
  console.log(failures ? `\n${failures} single-app check(s) FAILED` : '\nall single-app checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.log('solo-test crashed: ' + (e && e.stack || e)); process.exit(1); });
