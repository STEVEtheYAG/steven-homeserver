import importlib.util, json, os, tempfile, unittest
spec = importlib.util.spec_from_file_location('screen', os.path.join(os.path.dirname(__file__), '../monitor/screen.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)

class Screen(unittest.TestCase):
    def read(self, text):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'wall.json')
            with open(p, 'w') as f: f.write(text)
            return S.picked(p)
    def rec(self, v): return self.read(json.dumps({'rev': 1, 'recs': {'m/bri': {'o': 0, 'v': {'v': v}}}}))
    def test_picked(self):
        self.assertEqual(self.rec('70'), 70)
        self.assertEqual(self.rec('0'), 20)   # never black
        self.assertEqual(self.rec('999'), 100)
        self.assertIsNone(self.rec('bright'))
        self.assertIsNone(self.read('{"rev":1,"recs":{}}')); self.assertIsNone(self.read('{"re')); self.assertIsNone(S.picked('/nope'))
    def test_backlight_first(self):
        pic = []
        self.assertEqual(S.apply(40, lambda v: True, lambda v: pic.append(v) or True), 'backlight')
        self.assertEqual(pic, [100])  # not dimmed twice
        self.assertEqual(S.apply(40, lambda v: False, lambda v: pic.append(v) or True), 'picture')
        self.assertEqual(pic, [100, 40])
        self.assertIsNone(S.apply(40, lambda v: False, lambda v: False))
    def test_levels(self):
        self.assertEqual(S.levels('HDMI-1 disconnected (normal)\nDP-3 connected 1920x1080+0+0 (0x49e)\n\tGamma:      1.0:1.0:1.0\n\tBrightness: 0.60\n\tCRTC: 0\n'), {'DP-3': '0.60'})
        self.assertEqual(S.levels(None), {})
    def test_rest(self):
        self.assertEqual([S.wanted(80, False), S.wanted(None, False), S.wanted(None, False, True)], [80, None, 100])
        self.assertEqual([S.wanted(80, True, True, h) for h in (0, 5, 6, 12, 19, 20, 23)], [40, 40, 100, 100, 100, 40, 40])
        self.assertEqual(S.wanted(80, False, True, 21), 80)  # in use at night: the picked level

unittest.main()
