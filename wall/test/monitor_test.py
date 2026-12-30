"""python3 test/monitor_test.py  (everything is pretend: nothing is sent anywhere)"""
import json, os, sys, tempfile, time, unittest
os.environ['MONITOR_DIR'] = tempfile.mkdtemp()
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'monitor'))
import monitor as m


def pretend(ip='192.168.68.52', near=()):
    def run(*cmd, wait=0):
        if cmd[:1] == ('getent',):
            return cmd[2] + ' sonos.lan\n' if cmd[2].endswith('.7') else None
        if cmd[0] == 'systemd-hwdb':
            return 'ID_OUI_FROM_DATABASE=Sonos, Inc.\n'
        if 'addr' in cmd:
            return json.dumps([{'address': '00:11:22:33:44:55', 'addr_info': [{'local': ip, 'prefixlen': 22}]}])
        if 'route' in cmd:
            return json.dumps([{'gateway': '192.168.68.1'}])
        return json.dumps([{'dst': d, 'lladdr': a, 'state': [s]} for d, a, s in near])
    return run


class T(unittest.TestCase):
    def setUp(self):
        self.said = []
        m.Net.card, m.Home.hello = staticmethod(lambda: 'eth0'), staticmethod(self.said.append)

    def test_home(self):
        m.run = pretend(near=[('192.168.68.1', '00:aa:00:00:00:01', 'REACHABLE'), ('192.168.68.7', '00:0e:58:00:00:07', 'REACHABLE'),
                              ('192.168.70.8', 'fa:0e:58:00:00:08', 'REACHABLE'), ('192.168.68.9', '00:0e:58:00:00:09', 'STALE'), ('10.0.0.5', '00:0e:58:00:00:05', 'REACHABLE')])
        h = m.Home(); self.assertIsNone(h.view()); h.scan(); v = {d['ip']: d for d in h.view()}
        self.assertEqual(sorted(v), ['192.168.68.1', '192.168.68.52', '192.168.68.7', '192.168.70.8'])
        self.assertEqual([str(x) for x in self.said], ['192.168.%d.0/24' % i for i in (68, 69, 70, 71)])
        self.assertEqual((v['192.168.68.1']['what'], v['192.168.68.52']['what'], v['192.168.68.7']['n']), ('router', 'server', 'sonos'))
        self.assertIsNone(v['192.168.70.8']['by'])  # made-up address, as phones use
        self.assertFalse(any(d['new'] for d in v.values()))  # nothing is "new" on the first look
        h.known['fa:0e:58:00:00:08']['seen'] -= 700; h.began -= 9000; h.known['00:0e:58:00:00:07']['first'] = int(time.time())
        v = {d['ip']: d for d in h.view()}; self.assertFalse(v['192.168.70.8']['on']); self.assertTrue(v['192.168.68.7']['new'])
        self.assertEqual(set(m.Home().known), set(h.known))

    def test_only_home_networks(self):
        for ip in ('10.1.2.3', '172.17.0.2', '8.8.4.4'):
            m.run = pretend(ip); h = m.Home(); h.scan(); self.assertEqual(self.said, []); self.assertIsNone(h.view())

    def test_dropouts(self):
        os.path.exists(m.HERE + '/net.json') and os.remove(m.HERE + '/net.json')
        n, answers = m.Net(), [9, None, 9, None, None, 9]
        n.ping = lambda: answers.pop(0)
        ups = [n.look()['up'] for _ in range(6)]
        self.assertEqual(ups, [True, True, True, True, False, True]); self.assertEqual(len(n.drops), 1); self.assertIsNotNone(n.drops[0][1])


    def test_plex(self):
        def ask(path, key=None):
            return m.ET.fromstring('<M version="1.4-x"/>' if path == '/identity' else
                '<M><Video type="episode" title="Pilot" grandparentTitle="A Show" parentIndex="1" index="2"><User title="Sam"/><Player address="198.51.100.4" title="Chrome" state="paused"/><Session location="wan" bandwidth="21000"/></Video>'
                '<Video type="movie" title="A Film"><Player address="203.0.113.7" product="Plex Web"/><Session location="wan"/></Video><Track/></M>')
        m.ask_plex = ask
        with open(m.HERE + '/plex-key', 'w') as f:
            f.write('k')
        p = m.plex()['play']
        self.assertEqual([(x['who'], x['on']) for x in p], [('Sam', 'Chrome'), (None, 'Plex Web'), (None, 'A player')])
        self.assertEqual([(x['what'], x['paused']) for x in p], [('A Show · S1 E2', True), ('A Film', False), ('', False)])
        self.assertNotIn('198.51', json.dumps(p))


unittest.main()
