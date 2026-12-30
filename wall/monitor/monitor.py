#!/usr/bin/env python3
"""Looks at this server every few seconds and leaves the numbers where the wall can read them.
It only reads. The wall never gets Docker access or the Plex key, just the results."""
import ipaddress, json, os, re, socket, subprocess, sys, threading, time, urllib.error, urllib.request, xml.etree.ElementTree as ET

HOME = os.path.expanduser('~')
HERE = os.environ.get('MONITOR_DIR', HOME + '/family-monitor')
OUT = os.environ.get('MONITOR_OUT', HOME + '/family-wall-data/stats.json')
PLEX = os.environ.get('PLEX_URL', 'http://127.0.0.1:32400')
ASK = os.environ.get('ASK_HOSTS', '1.1.1.1:443 8.8.8.8:443').split()
SLOT = 1800  # the wall draws one bar per half hour


def run(*cmd, wait=12):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=wait)
        return r.stdout if r.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        return None


def read(path, other=None):
    try:
        with open(path) as f:
            return f.read()
    except OSError:
        return other


def write(path, data):
    with open(path + '.new', 'w') as f:
        json.dump(data, f)
    os.chmod(path + '.new', 0o600)
    os.replace(path + '.new', path)


class Net:
    """Traffic on the main connection, how quick the internet answers, and when it dropped out."""

    def __init__(self):
        try:
            s = json.loads(read(HERE + '/net.json', '{}'))
            self.slots = {int(k): v for k, v in s.get('slots', {}).items()}
            self.drops = [d for d in s.get('drops', []) if len(d) == 2]
        except (ValueError, TypeError, AttributeError):
            self.slots, self.drops = {}, []
        self.last, self.fails, self.first_fail = None, 0, 0
        if self.drops and self.drops[-1][1] is None:  # stopped mid-dropout: we can't know when it ended
            self.drops[-1][1] = self.drops[-1][0]

    @staticmethod
    def card():
        for line in read('/proc/net/route', '').splitlines()[1:]:
            c = line.split()
            if len(c) > 1 and c[1] == '00000000':
                return c[0]

    def rate(self):
        card, now = self.card(), time.monotonic()
        base = '/sys/class/net/%s/statistics/' % card
        rx, tx = read(base + 'rx_bytes'), read(base + 'tx_bytes')
        if not card or rx is None or tx is None:
            self.last = None
            return None, None
        now_is, was = (card, now, int(rx), int(tx)), self.last
        self.last = now_is
        if not was or was[0] != card or now - was[1] < 1 or int(rx) < was[2] or int(tx) < was[3]:
            return None, None
        return tuple(round((b - a) * 8 / (now - was[1]) / 1e6, 2) for a, b in ((was[2], int(rx)), (was[3], int(tx))))

    @staticmethod
    def ping():
        for a in ASK:
            host, port = a.rsplit(':', 1)
            t = time.monotonic()
            try:
                with socket.create_connection((host, int(port)), timeout=2.5):
                    return round((time.monotonic() - t) * 1000)
            except OSError:
                pass

    def look(self):
        ms, now = self.ping(), int(time.time())
        slot = now // SLOT
        if ms is None:
            self.fails += 1
            self.first_fail = self.first_fail or now
            if self.fails == 2:  # one lost answer is nothing, two in a row is a dropout
                self.drops.append([self.first_fail, None])
        else:
            if self.fails >= 2 and self.drops:
                self.drops[-1][1] = now
            self.fails = self.first_fail = 0
        down = self.fails >= 2
        if down or ms is not None:
            self.slots[slot] = 2 if down else max(self.slots.get(slot, 1), 1)
        self.slots = {k: v for k, v in self.slots.items() if k > slot - 48}
        self.drops = [d for d in self.drops if (d[1] or now) > now - 86400][-50:]
        write(HERE + '/net.json', {'slots': self.slots, 'drops': self.drops})
        rx, tx = self.rate()
        return {'up': not down, 'ms': ms, 'rx': rx, 'tx': tx, 'drops': self.drops,
                'bars': [self.slots.get(k, 0) for k in range(slot - 47, slot + 1)]}


def bytes_of(text):
    m = re.match(r'([\d.]+)\s*([kKMGT]?)(i?)B', text or '')
    return int(float(m[1]) * (1024 if m[3] else 1000) ** ' KMGT'.index(m[2].upper() or ' ')) if m else None


def docker():
    rows = run('docker', 'ps', '-a', '--format', '{{.Names}}\t{{.State}}\t{{.Status}}')
    if rows is None:
        return None
    use = {}
    for line in (run('docker', 'stats', '--no-stream', '--format', '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}', wait=20) or '').splitlines():
        c = line.split('\t')
        if len(c) == 3:
            try:
                use[c[0]] = (round(float(c[1].rstrip('%')) / (os.cpu_count() or 1), 1), bytes_of(c[2].split('/')[0].strip()))
            except ValueError:
                pass
    out = []
    for line in rows.splitlines():
        n, state, status = (line.split('\t') + ['', ''])[:3]
        code = re.search(r'\((\d+)\)', status)
        # 0 is a tidy finish; 137 and 143 mean someone stopped it. Neither is a fault
        bad = state in ('restarting', 'dead') or 'unhealthy' in status or (state == 'exited' and bool(code) and code[1] not in ('0', '137', '143'))
        cpu, mem = use.get(n, (None, None))
        out.append({'n': n, 'on': state == 'running', 'bad': bad, 's': status, 'cpu': cpu, 'mem': mem})
    return sorted(out, key=lambda c: (not c['bad'], not c['on'], c['n']))[:40]


def ask_plex(path, key=None):
    r = urllib.request.Request(PLEX + path, headers={'X-Plex-Token': key} if key else {})
    # Straight to this computer: no proxy, and nowhere else
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r, timeout=4) as f:
        return ET.fromstring(f.read(2_000_000))


def title(x):
    """A film by its name, an episode by its show, a song with its artist."""
    t, show = x.get('title') or '', x.get('grandparentTitle') or ''
    if x.get('type') == 'episode' and show:
        s, e = x.get('parentIndex'), x.get('index')
        return f'{show} · S{s} E{e}' if s and e else show
    return (f'{t} · {show}' if show and t else t or show)[:120]


def plex():
    seen = HERE + '/plex-seen'
    try:
        v = ask_plex('/identity').get('version', '')
    except (OSError, ET.ParseError, ValueError):
        return {'up': False} if os.path.exists(seen) else None
    if not os.path.exists(seen):
        open(seen, 'w').close()
    out, key = {'up': True, 'v': v.split('-')[0]}, read(HERE + '/plex-key', '').strip()
    if not key:
        return out
    try:
        play = []
        for x in ask_plex('/status/sessions', key):
            p, u = x.find('Player'), x.find('User')
            p = p if p is not None else {}
            play.append({'on': p.get('title') or p.get('product') or 'A player', 'paused': p.get('state') == 'paused',
                         'who': (u.get('title') if u is not None else None) or None, 'what': title(x)})
        out['play'] = play[:10]
    except urllib.error.HTTPError as e:
        out['key'] = e.code not in (401, 403)
    except (OSError, ET.ParseError, ValueError):
        pass
    return out


def drives():
    """Every real drive except the one the system is on, biggest first."""
    out, seen = [], {os.stat('/').st_dev, os.stat(HOME).st_dev}
    for line in read('/proc/mounts', '').splitlines():
        dev, at, kind = line.split()[:3]
        at = at.encode().decode('unicode_escape')
        if not dev.startswith('/dev/') or dev.startswith('/dev/loop') or kind in ('squashfs', 'vfat', 'iso9660') or at.startswith(('/boot', '/snap', '/var/lib/docker')):
            continue
        try:
            st, d = os.statvfs(at), os.stat(at).st_dev
        except OSError:
            continue
        if d in seen or not st.f_blocks:
            continue
        seen.add(d)
        out.append({'n': os.path.basename(at) or at, 'used': (st.f_blocks - st.f_bfree) * st.f_frsize, 'all': st.f_blocks * st.f_frsize})
    return sorted(out, key=lambda x: -x['all'])[:4]


def speaker():
    if not os.path.exists(HOME + '/family-speaker/ready'):
        return None
    return run('systemctl', '--user', 'is-active', 'family-speaker') is not None


def router_name(ip):
    n = (run('getent', 'hosts', ip, wait=3) or '').split()
    return n[1].split('.')[0] if len(n) > 1 and not n[1][0].isdigit() else None


def maker(mac):
    m = re.search(r'ID_OUI_FROM_DATABASE=(.+)', run('systemd-hwdb', 'query', 'OUI:' + mac.replace(':', '').upper()) or '')
    return m[1].strip() if m else None


class Home:
    """Who is on the family's own home network. Says hello to each address, then reads who answered from the system's own list."""

    def __init__(self):
        try:
            s = json.loads(read(HERE + '/devices.json', '{}'))
            self.known, self.began = {k: v for k, v in s.get('known', {}).items() if 'seen' in v}, s.get('began')
        except (ValueError, TypeError, AttributeError):
            self.known, self.began = {}, None
        self.ready = False

    @staticmethod
    def hello(net):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            for host in net.hosts():
                try:
                    s.sendto(b'', (str(host), 9))
                except OSError:
                    pass
                time.sleep(.004)
        time.sleep(7)  # long enough for ones that have left to be crossed off

    def scan(self):
        card = Net.card()
        try:
            me = next(a for a in json.loads(run('ip', '-j', '-4', 'addr', 'show', 'dev', card or '') or '[]') if a.get('addr_info'))
            at = me['addr_info'][0]
            net = ipaddress.ip_network('%s/%d' % (at['local'], max(22, at['prefixlen'])), strict=False)
            gate = next((r.get('gateway') for r in json.loads(run('ip', '-j', '-4', 'route', 'show', 'default') or '[]')), None)
        except (StopIteration, ValueError, KeyError):
            return
        if not net.subnet_of(ipaddress.ip_network('192.168.0.0/16')):  # only a home router's network, never anything else
            return
        found = {me['address']: at['local']}
        # Decos hand out four blocks of 256 addresses. One block at a time, so the system's list never overflows
        for part in net.subnets(new_prefix=24) if net.prefixlen < 24 else [net]:
            self.hello(part)
            for n in json.loads(run('ip', '-j', '-4', 'neigh', 'show', 'dev', card) or '[]'):
                if n.get('lladdr') and 'REACHABLE' in n.get('state', []) and ipaddress.ip_address(n['dst']) in net:
                    found.setdefault(n['lladdr'], n['dst'])
        now = int(time.time())
        self.began = self.began or now
        for mac, ip in found.items():
            d = self.known.setdefault(mac, {'first': now})
            d.update(ip=ip, seen=now, what='server' if mac == me['address'] else 'router' if ip == gate else '')
            if now - d.get('asked', 0) > (86400 if d.get('n') else 1800):
                d['asked'] = now
                d['n'] = router_name(ip) or d.get('n')
                # This bit means the device made its address up, as phones do, so there's no maker to find
                d['by'] = None if int(mac[:2], 16) & 2 else maker(mac)
        self.known = {k: v for k, v in self.known.items() if v['seen'] > now - 30 * 86400}
        self.ready = True
        write(HERE + '/devices.json', {'began': self.began, 'known': self.known})

    def forever(self):
        while True:
            try:
                self.scan()
            except Exception as e:
                print('Skipped one look at the network:', repr(e), file=sys.stderr, flush=True)
            time.sleep(50)

    def view(self):
        if not self.ready:
            return None
        now, out = time.time(), []
        for mac, d in list(self.known.items()):
            # Phones nap, so one quiet minute doesn't mean gone
            out.append({'id': mac, 'ip': d['ip'], 'n': d.get('n'), 'by': d.get('by'), 'what': d['what'], 'seen': d['seen'], 'on': d['seen'] > now - 600,
                        'new': d['first'] > self.began + 3600 and d['first'] > now - 86400})
        return sorted(out, key=lambda d: (not d['on'], 0 if d['on'] else -d['seen'], [int(x) for x in d['ip'].split('.')]))[:80]


def main():
    once, net, box, nxt = '--once' in sys.argv, Net(), None, 0
    home = Home()
    if not once:
        threading.Thread(target=home.forever, daemon=True).start()
    while True:
        t = time.monotonic()
        try:
            if t >= nxt:
                box, nxt = docker(), t + 30
            write(OUT, {'at': int(time.time()), 'net': net.look(), 'docker': box, 'plex': plex(), 'drives': drives(), 'speaker': speaker(), 'home': home.view()})
        except Exception as e:  # keep going: the next look may be fine
            print('Skipped one look:', repr(e), file=sys.stderr, flush=True)
        if once:
            return
        time.sleep(max(1, 10 - (time.monotonic() - t)))


if __name__ == '__main__':
    main()
