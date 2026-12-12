"""Test de l'appli autonome : service worker, hors ligne, mise à jour, ceinture Bluetooth simulée,
coaching en direct, fin de séance pré-remplie, test étalon mesuré par la ceinture."""
import functools, http.server, mimetypes, pathlib, re, shutil, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVE = pathlib.Path('/tmp/zo-serve')
SHOTS = ROOT / 'test' / 'shots'
SHOTS.mkdir(exist_ok=True)
if SERVE.exists():
    shutil.rmtree(SERVE)
shutil.copytree(ROOT / 'docs', SERVE)

mimetypes.add_type('application/manifest+json', '.webmanifest')
mimetypes.add_type('font/woff2', '.woff2')


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(Quiet, directory=str(SERVE)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://localhost:8765/'
VERSION = (ROOT / 'VERSION').read_text().strip()
NEXT = VERSION + '-test'

# Ceinture simulée : service heart_rate, une mesure par seconde (drapeaux 0x16 : contact détecté + intervalles RR)
BT_MOCK = r'''
(() => {
  let hr = 120;
  window.__setHr = v => { hr = v; };
  const ch = new EventTarget();
  ch.startNotifications = async () => {
    clearInterval(window.__btTimer);
    window.__btTimer = setInterval(() => {
      if (!dev.gatt.connected) return;
      ch.value = new DataView(new Uint8Array([0x16, hr & 255, 0x00, 0x03]).buffer);
      ch.dispatchEvent(new Event('characteristicvaluechanged'));
    }, 1000);
    return ch;
  };
  const svc = { getCharacteristic: async u => { window.__btChar = u; return ch; } };
  const server = { getPrimaryService: async u => { window.__btSvc = u; return svc; } };
  const dev = new EventTarget();
  dev.name = 'HRM-Dual:123456'; dev.id = 'hrm';
  dev.gatt = { connected: false, connect: async () => { if (window.__btRefuse) throw new DOMException('busy', 'NetworkError'); dev.gatt.connected = true; return server; },
               disconnect: () => { dev.gatt.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); } };
  window.__btDrop = () => { dev.gatt.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); };
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: {
    requestDevice: async o => { window.__btOpts = o; if (window.__btReject) throw new DOMException(window.__btReject, 'NotFoundError'); return dev; },
    getAvailability: async () => !window.__btOff } });
})();
'''

errors, results = [], []


def attach(page, tag):
    page.on('console', lambda m: errors.append(f'[{tag}] console.{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: errors.append(f'[{tag}] pageerror: {e}'))


def check(cond, label):
    results.append((bool(cond), label))
    print(('OK  ' if cond else 'ÉCHEC ') + label)


def nums(t):
    return [int(x) for x in re.findall(r'\d+', t)]


def run(page, ms, step=1000):
    left = ms
    while left > 0:
        page.clock.run_for(min(step, left))
        left -= step


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

    # ===== 1. Installation, service worker, hors ligne, mise à jour (horloge réelle) =====
    ctx = browser.new_context(viewport={'width': 393, 'height': 851}, device_scale_factor=2, color_scheme='light', locale='fr-FR', service_workers='allow')
    page = ctx.new_page(); attach(page, 'sw')
    page.goto(URL)
    page.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true)')
    page.wait_for_timeout(800)
    page.reload(); page.wait_for_timeout(800)
    check(page.evaluate('!!navigator.serviceWorker.controller'), 'service worker actif après rechargement')
    man = page.evaluate("fetch('manifest.webmanifest').then(r => r.json())")
    check(man['display'] == 'standalone' and any(i.get('purpose') == 'maskable' for i in man['icons']), 'manifeste installable (standalone, icône maskable)')
    check(f'Version {VERSION}' in page.inner_text('#foot'), f'version {VERSION} affichée en bas de page')
    fonts = page.evaluate("document.fonts.ready.then(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight))")
    check(any('Barlow Condensed' in f for f in fonts), 'polices locales chargées : ' + ', '.join(sorted(set(fonts))))
    ctx.set_offline(True)
    page.reload(); page.wait_for_timeout(600)
    check(page.is_visible('.brand') and page.locator('.sess, .hero, h1').count() > 0, 'appli utilisable hors ligne')
    ctx.set_offline(False)
    # Nouvelle version publiée : le bandeau doit apparaître, puis la page se recharge sur la nouvelle version
    sw = (SERVE / 'sw.js').read_text(encoding='utf-8')
    (SERVE / 'sw.js').write_text(sw.replace(f"const VERSION = '{VERSION}'", f"const VERSION = '{NEXT}'"), encoding='utf-8')
    app_js = (SERVE / 'app.js').read_text(encoding='utf-8')
    (SERVE / 'app.js').write_text(app_js.replace(f"const APP_VERSION = '{VERSION}'", f"const APP_VERSION = '{NEXT}'"), encoding='utf-8')
    page.evaluate('navigator.serviceWorker.getRegistration().then(r => r.update())')
    page.wait_for_selector('#upd:not([hidden])', timeout=8000)
    check(page.is_visible('#upd'), 'bandeau « nouvelle version » affiché')
    page.screenshot(path=str(SHOTS / 'm_update.png'))
    with page.expect_navigation(timeout=8000):
        page.click('[data-act=doupdate]')
    page.wait_for_timeout(600)
    check(f'Version {NEXT}' in page.inner_text('#foot') and page.is_hidden('#upd'), f'mise à jour appliquée ({NEXT}) et bandeau masqué')
    (SERVE / 'sw.js').write_text(sw, encoding='utf-8')
    (SERVE / 'app.js').write_text(app_js, encoding='utf-8')
    ctx.close()

    # ===== 2. Ceinture, coaching en direct, fin de séance (horloge simulée) =====
    ctx = browser.new_context(viewport={'width': 393, 'height': 851}, device_scale_factor=2, color_scheme='light', locale='fr-FR', service_workers='block')
    ctx.add_init_script(BT_MOCK)
    page = ctx.new_page(); attach(page, 'bt')
    page.clock.install()
    page.goto(URL); page.wait_for_timeout(400)
    check(page.inner_text('#btBtn').strip() == 'Connecter la ceinture', 'bouton « Connecter la ceinture » dans l’en-tête')
    page.evaluate("location.hash = '#zones'"); page.wait_for_timeout(200)
    page.fill('#zoneform input[name=fcMax]', '195')
    page.fill('#zoneform input[name=fcRepos]', '55')
    page.click('#zoneform button[type=submit]'); page.wait_for_timeout(200)
    # Échecs : le vrai message de Chrome doit déboucher sur une explication, sauf si l'utilisateur ferme la liste
    for msg, expect in [('User denied the browser permission to scan for Bluetooth devices.', 'Position'),
                        ('Bluetooth adapter not available.', 'ne voit pas le Bluetooth'),
                        ('Web Bluetooth API globally disabled.', 'Paramètres des sites')]:
        page.evaluate(f"window.__btReject = {msg!r}")
        page.click('#btBtn'); page.wait_for_timeout(250)
        txt = page.inner_text('#dlg') if page.is_visible('#dlg') else ''
        check(expect in txt and msg in txt, f'échec « {msg} » : explication + détail technique affichés')
        if page.is_visible('#dlg'):
            page.click('#dlg [data-act=close]'); page.wait_for_timeout(100)
    page.evaluate("navigator.brave = { isBrave: async () => true }; window.__btReject = 'Web Bluetooth API globally disabled.'")
    page.click('#btBtn'); page.wait_for_timeout(250)
    check(page.is_visible('#dlg') and 'brave://flags' in page.inner_text('#dlg'), 'Brave : explication pour activer le Bluetooth ou passer par Chrome')
    page.click('#dlg [data-act=close]'); page.wait_for_timeout(100)
    page.evaluate("delete navigator.brave")
    page.evaluate("window.__btReject = 'User cancelled the requestDevice() chooser.'")
    page.click('#btBtn'); page.wait_for_timeout(250)
    check(not page.is_visible('#dlg'), 'liste fermée par l’utilisateur : rien ne s’affiche')
    page.evaluate("window.__btReject = null")
    page.screenshot(path=str(SHOTS / 'm_bt_fail.png'))
    page.click('#btBtn'); page.wait_for_timeout(200)
    run(page, 2000); page.wait_for_timeout(100)
    check(page.evaluate("window.__btOpts.filters[0].services[0] === 'heart_rate' && window.__btSvc === 'heart_rate' && window.__btChar === 'heart_rate_measurement'"), 'demande Bluetooth limitée au service cardio')
    check('120' in page.inner_text('#btBtn'), 'cardio affiché dans l’en-tête : ' + page.inner_text('#btBtn'))
    # FC de repos mesurée sur 1 min
    page.evaluate('__setHr(52)')
    page.click('#zoneform [data-act=measure]')
    run(page, 62000); page.wait_for_timeout(100)
    check(page.input_value('#zoneform input[name=fcRepos]') == '52', 'FC de repos mesurée avec la ceinture : ' + page.input_value('#zoneform input[name=fcRepos]'))
    page.click('#zoneform button[type=submit]'); page.wait_for_timeout(200)
    page.evaluate("location.hash = '#aujourdhui'"); page.wait_for_timeout(300)
    page.evaluate('__setHr(132)'); run(page, 1500); page.wait_for_timeout(100)
    page.screenshot(path=str(SHOTS / 'm_home_connected.png'))
    # Coupure puis reconnexion automatique
    page.evaluate('__btDrop()'); page.wait_for_timeout(50)
    lost = page.inner_text('#btBtn')
    run(page, 3500); page.wait_for_timeout(100)
    check('Reconnexion' in lost and 'bpm' in page.inner_text('#btBtn'), f'reconnexion automatique ({lost.strip()} → {page.inner_text("#btBtn").strip()})')

    # Séance de seuil (semaine 3)
    page.evaluate("location.hash = '#plan'"); page.wait_for_timeout(200)
    page.locator('.sess').nth(6).click(); page.wait_for_timeout(200)
    page.click('#dlg [data-act=start]'); page.wait_for_timeout(300)
    check(page.is_visible('#pl-live') and page.is_hidden('#pl-livehint'), 'lecteur : cardio en direct visible, aide « sans ceinture » masquée')
    for _ in range(14):
        if page.inner_text('#pl-step').startswith('Seuil'):
            break
        page.click('[data-act=pl-next]'); page.wait_for_timeout(40)
    rng = nums(page.inner_text('#pl-bpm'))
    lo, hi = rng[0], rng[1]
    print('Étape :', page.inner_text('#pl-step'), '| cible', lo, '–', hi)
    page.evaluate(f'__setHr({lo + 3})'); run(page, 20000); page.wait_for_timeout(100)
    check(page.inner_text('#pl-ls') == 'Dans la zone' and page.locator('#pl-check.on').count() == 0, 'dans la zone, pas de vérif manuelle demandée')
    page.screenshot(path=str(SHOTS / 'm_player_in.png'))
    page.evaluate(f'__setHr({lo - 9})')
    run(page, 70000 + 21000); page.wait_for_timeout(100)
    cue = page.inner_text('#pl-cue')
    check(page.inner_text('#pl-ls') == 'Trop bas' and 'Trop bas' in cue, 'alerte « trop bas » après la période de grâce : ' + cue)
    page.screenshot(path=str(SHOTS / 'm_player_low.png'))
    page.evaluate(f'__setHr({lo + 4})'); run(page, 6000); page.wait_for_timeout(100)
    check('revenu dans la zone' in page.inner_text('#pl-cue'), 'retour dans la zone annoncé')
    page.evaluate(f'__setHr({hi + 8})')
    seen_high = False
    for _ in range(80):
        run(page, 1000)
        if 'Trop haut' in page.inner_text('#pl-cue'):
            seen_high = True
            break
    check(seen_high, 'alerte « trop haut » (au plus une alerte par minute)')
    page.evaluate(f'__setHr({lo + 3})'); run(page, 60000)
    page.click('#pl-endb'); page.click('#pl-endb'); page.wait_for_timeout(300)
    form = page.inner_text('#endform')
    avg = page.input_value('#endform input[name=avgHr]')
    print('Fin de séance :', form.split('\n')[0])
    check('Cardio enregistré par la ceinture' in form and 'Temps dans la zone visée' in form and avg.isdigit(), f'fin de séance pré-remplie (FC moy {avg})')
    page.screenshot(path=str(SHOTS / 'm_end.png'))
    page.click('#endform button[type=submit]'); page.wait_for_timeout(300)
    page.clock.run_for(500)
    stored = page.evaluate("""new Promise(res => { const r = indexedDB.open('zone-optimale', 1); r.onsuccess = () => { const t = r.result.transaction('log', 'readonly').objectStore('log').getAll(); t.onsuccess = () => res(t.result); }; })""")
    check(len(stored) == 1 and stored[0].get('compliance') and stored[0]['fit']['live'], 'séance enregistrée dans l’appareil avec la courbe et le temps dans la zone')
    page.reload(); page.wait_for_timeout(500)
    page.evaluate("location.hash = '#progres'"); page.wait_for_timeout(300)
    check(page.locator('[data-act=entry], .entry, .logrow, tr').count() > 0, 'séance retrouvée après rechargement')
    page.screenshot(path=str(SHOTS / 'm_progres.png'), full_page=True)

    # Test étalon mesuré par la ceinture
    page.click('#btBtn'); page.wait_for_timeout(100); run(page, 1500)
    page.evaluate("location.hash = '#plan'"); page.wait_for_timeout(200)
    page.locator('.sess', has_text='Test étalon').first.click(); page.wait_for_timeout(200)
    page.click('#dlg [data-act=start]'); page.wait_for_timeout(300)
    for _ in range(14):
        if page.inner_text('#pl-step').startswith('Palier 1'):
            break
        page.click('[data-act=pl-next]'); page.wait_for_timeout(40)
    k_stop = 0
    for sec in range(360 + 360 + 180 + 95):
        name = page.inner_text('#pl-step')
        if name.startswith('Palier 1'): hr = 120
        elif name.startswith('Palier 2'): hr = 145
        elif name.startswith('Palier 3'): hr = 168
        else:
            k_stop += 1
            hr = round(168 - 40 * min(1, k_stop / 60))
        page.evaluate(f'__setHr({hr})')
        page.clock.run_for(1000)
    page.click('#pl-endb'); page.click('#pl-endb'); page.wait_for_timeout(300)
    vals = {k: page.input_value(f'#endform input[name={k}]') for k in ('p1', 'p2', 'p3', 'hr60')}
    print('Test étalon pré-rempli :', vals)
    ok_vals = all(vals[k].isdigit() for k in vals) and abs(int(vals['p1']) - 120) <= 1 and abs(int(vals['p2']) - 145) <= 1 and abs(int(vals['p3']) - 168) <= 1 and abs(int(vals['hr60']) - 128) <= 3
    check(ok_vals, 'paliers et récupération du test étalon remplis par la ceinture')
    page.screenshot(path=str(SHOTS / 'm_end_test.png'))
    page.click('#dlg [data-act=close]'); page.wait_for_timeout(100)
    # Aide Bluetooth
    page.click('#btBtn'); page.wait_for_timeout(150)
    check(page.is_visible('#dlg [data-act=btoff]'), 'aide ceinture avec « Déconnecter » quand connectée')
    page.screenshot(path=str(SHOTS / 'm_bt_help.png'))
    page.click('#dlg [data-act=btoff]'); page.wait_for_timeout(100)
    check(page.inner_text('#btBtn').strip() == 'Connecter la ceinture', 'déconnexion')
    ctx.close()

    # ===== 3. Sans Bluetooth (navigateur non compatible) et mode sombre =====
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, device_scale_factor=2, color_scheme='dark', locale='fr-FR', service_workers='block')
    ctx.add_init_script("Object.defineProperty(navigator, 'bluetooth', { value: undefined, configurable: true })")
    page = ctx.new_page(); attach(page, 'nobt')
    page.goto(URL); page.wait_for_timeout(400)
    page.click('#btBtn'); page.wait_for_timeout(150)
    check('Chrome' in page.inner_text('#dlg'), 'navigateur sans Bluetooth : explication affichée')
    page.click('#dlg [data-act=close]'); page.wait_for_timeout(100)
    page.screenshot(path=str(SHOTS / 'm_home_dark.png'))
    over = page.evaluate("[...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed').map(e => e.tagName + '.' + e.className).slice(0, 5)")
    check(not over, 'rien ne dépasse à 360 px de large ' + str(over))
    page.click('[data-act=startlibre]'); page.wait_for_timeout(300)
    check(page.is_visible('#pl-livehint') and page.is_hidden('#pl-live'), 'lecteur sans ceinture : aide visible')
    page.screenshot(path=str(SHOTS / 'm_player_nobt.png'))
    ctx.close()
    browser.close()

srv.shutdown()
bad = [e for e in errors if 'Failed to load resource' not in e or 'offline' not in e]
print('\nErreurs console :', len(bad))
for e in bad[:30]:
    print(' ', e)
fails = [l for c, l in results if not c]
print(f'\n{len(results) - len(fails)}/{len(results)} vérifications réussies.')
sys.exit(1 if fails else 0)
