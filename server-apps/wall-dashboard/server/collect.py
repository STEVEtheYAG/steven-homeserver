#!/usr/bin/env python3
"""Read-only local monitor. Writes a public-to-the-local-kiosk JSON snapshot."""
import argparse
import datetime
import glob
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time

def read(path):
    try:
        return Path(path).read_text().strip()
    except OSError:
        return ""

def command(args, timeout=12):
    try:
        p = subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=True)
        return p.stdout, None
    except (OSError, subprocess.SubprocessError) as exc:
        return "", type(exc).__name__

def cpu_ticks():
    row = read("/proc/stat").splitlines()[0].split()[1:9]
    vals = list(map(int, row))
    return sum(vals), sum(vals[3:5])

def cpu_model():
    for row in read("/proc/cpuinfo").splitlines():
        if row.startswith("model name"):
            return row.split(":", 1)[1].strip()
    return "CPU"

def temp_c():
    sensors = []
    for hw in sorted(glob.glob("/sys/class/hwmon/hwmon*")):
        name = read(hw + "/name")
        if name not in ("coretemp", "k10temp", "zenpower", "cpu_thermal"):
            continue
        for f in glob.glob(hw + "/temp*_input"):
            try:
                v = float(read(f)) / 1000
                if 0 < v < 150:
                    sensors.append(v)
            except ValueError:
                pass
    if not sensors:
        for zone in glob.glob("/sys/class/thermal/thermal_zone*"):
            if read(zone + "/type") in ("x86_pkg_temp", "cpu-thermal", "cpu_thermal"):
                try:
                    v = float(read(zone + "/temp")) / 1000
                    if 0 < v < 150:
                        sensors.append(v)
                except ValueError:
                    pass
    return round(max(sensors), 1) if sensors else None

def memory():
    m = {}
    for line in read("/proc/meminfo").splitlines():
        parts = line.split()
        if len(parts) >= 2:
            m[parts[0].rstrip(":")] = int(parts[1]) * 1024
    total, available = m.get("MemTotal", 0), m.get("MemAvailable", 0)
    swap_total, swap_free = m.get("SwapTotal", 0), m.get("SwapFree", 0)
    return dict(total=total, used=max(total-available, 0), available=available,
                swap_total=swap_total, swap_used=max(swap_total-swap_free, 0))

def disks():
    out = []
    for path, label in [("/", "System"), ("/mnt/plex", "Plex media")]:
        if path != "/" and not os.path.ismount(path):
            out.append(dict(path=path, label=label, mounted=False))
            continue
        try:
            s = os.statvfs(path)
            total, free, available = s.f_blocks*s.f_frsize, s.f_bfree*s.f_frsize, s.f_bavail*s.f_frsize
            used = max(total-free, 0)
            out.append(dict(path=path, label=label, mounted=True, total=total, used=used,
                            available=available, percent=round(100*used/max(1,used+available),1)))
        except OSError:
            out.append(dict(path=path, label=label, mounted=False))
    return out

def network():
    default = None
    for row in read("/proc/net/route").splitlines()[1:]:
        parts = row.split()
        if len(parts) >= 8 and parts[1] == "00000000" and parts[0] != "lo":
            if default is None or int(parts[6]) < default[1]:
                default = (parts[0], int(parts[6]))
    if not default:
        return None
    interface = default[0]
    for row in read("/proc/net/dev").splitlines()[2:]:
        left, sep, right = row.partition(":")
        if sep and left.strip() == interface:
            fields = right.split()
            return (interface, int(fields[0]), int(fields[8]))
    return None

def docker():
    fmt = '{{.Names}}\t{{.Image}}\t{{.State}}\t{{.Status}}\t{{.Label "com.docker.compose.project"}}'
    ps, error = command(["docker", "ps", "-a", "--format", fmt])
    if error:
        return {"available": False, "error": error, "containers": []}
    stats, stats_error = command(["docker", "stats", "--no-stream", "--format", "{{json .}}"], timeout=20) if ps.strip() else ("", None)
    values = {}
    for row in stats.splitlines():
        try:
            item = json.loads(row)
            values[item.get("Name", "")] = item
        except (ValueError, TypeError):
            continue
    result = []
    for line in ps.splitlines():
        parts = line.split("\t", 4)
        if len(parts) != 5:
            continue
        name, image, state, status, project = parts
        stat = values.get(name, {})
        # Include only the explicitly selected fields. Never expose Docker labels,
        # environment variables, passwords, mounts, socket, or inspect output.
        health = ("unhealthy" if "(unhealthy)" in status else
                  "healthy" if "(healthy)" in status else
                  "starting" if "(health: starting)" in status else "not configured")
        result.append(dict(name=name, image=image, state=state, status=status,
                           project=project or "Standalone", health=health,
                           cpu=stat.get("CPUPerc"), memory=stat.get("MemUsage"),
                           memory_percent=stat.get("MemPerc"), net=stat.get("NetIO")))
    return dict(available=True, containers=sorted(result,key=lambda x:x["name"].lower()), stats_error=stats_error)

def sample(previous):
    now = time.monotonic()
    ticks = cpu_ticks()
    net = network()
    if previous is None:
        time.sleep(0.6)
        previous = (now, ticks, net)
        now, ticks, net = time.monotonic(), cpu_ticks(), network()
    elapsed = max(.001, now-previous[0])
    total_delta = ticks[0]-previous[1][0]
    idle_delta = ticks[1]-previous[1][1]
    pct = round(max(0,min(100,100*(total_delta-idle_delta)/total_delta)),1) if total_delta>0 else None
    nic = None
    if net:
        earlier = previous[2]
        nic = dict(interface=net[0], rx_total=net[1], tx_total=net[2], rx_rate=None, tx_rate=None)
        if earlier and earlier[0] == net[0] and net[1]>=earlier[1] and net[2]>=earlier[2]:
            nic.update(rx_rate=round((net[1]-earlier[1])/elapsed), tx_rate=round((net[2]-earlier[2])/elapsed))
    result = dict(schema=1, collected_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                  hostname=socket.gethostname(), uptime=float(read("/proc/uptime").split()[0]),
                  cpu=dict(model=cpu_model(), cores=os.cpu_count(), percent=pct, temperature=temp_c(), load=list(os.getloadavg())),
                  memory=memory(), disks=disks(), network=nic, docker=docker())
    return result, (now,ticks,net)

def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=".metrics-", dir=path.parent)
    try:
        with os.fdopen(fd,"w") as f:
            json.dump(data, f, allow_nan=False, separators=(",", ":"))
        os.chmod(name, 0o644)
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--interval", type=int, default=15)
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args()
    previous = None
    while True:
        start = time.monotonic()
        try:
            data, previous = sample(previous)
            write_json(args.output, data)
            print("Published metrics: " + data["collected_at"], flush=True)
        except (OSError, ValueError, IndexError, ZeroDivisionError) as exc:
            print("Metrics unavailable: " + str(exc), flush=True)
            if args.once:
                raise
        if args.once:
            return
        time.sleep(max(1, max(10, args.interval)-(time.monotonic()-start)))

if __name__ == "__main__":
    main()
