"""Turns one short recording into words. The sound is only ever held in memory, and the words are never logged."""
import io, json, os, threading, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import numpy as np, sherpa_onnx

DIR, MOST = os.environ.get('MODEL_DIR', '/model'), 2_000_000
model = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f'{DIR}/encoder.int8.onnx', decoder=f'{DIR}/decoder.int8.onnx', tokens=f'{DIR}/tokens.txt', num_threads=min(4, os.cpu_count() or 2))
one = threading.Lock()


def hear(b):
    with wave.open(io.BytesIO(b)) as w:
        if w.getnchannels() != 1 or w.getsampwidth() != 2 or not 8000 <= w.getframerate() <= 96000: raise ValueError('wrong kind of sound')
        rate, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), '<i2').astype('float32') / 32768
    if len(x) < rate * .2: return ''
    x = x - x.mean(); x = x * min(20, .5 / max(1e-4, float(np.abs(x).max())))  # a quiet voice across the kitchen is turned up
    with one:
        s = model.create_stream(); s.accept_waveform(rate, x); model.decode_stream(s)
        return s.result.text.strip()


class Ears(BaseHTTPRequestHandler):
    def out(self, code, d):
        b = json.dumps(d).encode(); self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_GET(self): self.out(200 if self.path == '/health' else 404, {'ok': self.path == '/health'})

    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        if self.path != '/hear' or not 0 < n <= MOST: return self.out(400, {'error': 'no'})
        try: self.out(200, {'text': hear(self.rfile.read(n))})
        except (ValueError, EOFError, wave.Error): self.out(400, {'error': 'not a recording'})

    def log_message(self, *a): pass


if __name__ == '__main__':
    print('Listening for the wall'); ThreadingHTTPServer(('', 8070), Ears).serve_forever()
