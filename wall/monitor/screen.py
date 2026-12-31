#!/usr/bin/env python3
"""Sets the wall screen's brightness to the one picked in Settings, or the screensaver's own level while that is on: 100%, or 40% from 8 pm to 6 am. Runs on the server as a user service.
Uses the screen's own backlight when it answers, and dims the picture when it doesn't."""
import json, os, re, subprocess, time

DATA = os.environ.get('WALL_DATA', os.path.expanduser('~/family-wall-data'))

def picked(path):
    """The brightness in the wall's file, 20 to 100. None until someone picks one."""
    try:
        with open(path) as f: v = int(json.load(f)['recs']['m/bri']['v']['v'])
    except (OSError, ValueError, KeyError, TypeError): return None
    return min(100, max(20, v))

DAY, NIGHT = 100, 40

def saver_level(hour):
    """The screensaver's brightness at this hour, 0 to 23."""
    return NIGHT if hour >= 20 or hour < 6 else DAY

def resting(path):
    try:
        with open(path) as f: return json.load(f)['rest'] is True
    except (OSError, ValueError, KeyError, TypeError): return False

def wanted(bri, rest, dimmed=False, hour=12):
    """What the screen should be at now. dimmed: it was dimmed here before, so it has to be brought back."""
    if rest: return saver_level(hour)
    return 100 if bri is None and dimmed else bri

def run(*cmd):
    try: r = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired): return None
    return r.stdout if r.returncode == 0 else None

def backlight(v): return run('ddcutil', 'setvcp', '10', str(v)) is not None

def levels(text): return dict(re.findall(r'^(\S+) connected.*?\n\s+Brightness: ([\d.]+)', text or '', re.M | re.S))

def picture(v):
    """xrandr can set the brightness and still report an error, so look at the result, not the exit code."""
    want = v / 100
    off = lambda: [n for n, b in levels(run('xrandr', '--verbose')).items() if abs(float(b) - want) > .03]
    for n in off(): run('xrandr', '--output', n, '--brightness', f'{want:.2f}')
    return bool(levels(run('xrandr', '--verbose'))) and not off()

def apply(v, light=backlight, pic=picture):
    """'backlight', 'picture', or None if neither worked."""
    if light(v): pic(100); return 'backlight'
    return 'picture' if pic(v) else None

def main():
    path, saver, done, how, at = os.path.join(DATA, 'wall.json'), os.path.join(DATA, 'screen.json'), None, None, 0
    bri, seen = None, None
    while True:
        try: m = os.stat(path).st_mtime_ns
        except OSError: m = None
        if m != seen: bri, seen = picked(path), m
        v, now = wanted(bri, resting(saver), done is not None, time.localtime().tm_hour), time.monotonic()
        # Again every minute while only the picture can be dimmed: a restarted desktop forgets it
        if v is not None and (v != done or how != 'backlight' and now - at > 60):
            was, how = how, apply(v)
            at, done = now, v if how else None
            if how != was: print(f'Brightness is set with the {how}' if how else 'No screen answered, trying again', flush=True)
        time.sleep(.25 if how or v is None else 5)

if __name__ == '__main__': main()
