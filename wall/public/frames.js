// Cuts a stream of JPEGs (multipart/x-mixed-replace, each part with a Content-Length) into single pictures
(root => {
  const END = [13, 10, 13, 10], MOST = 8e6;
  const find = (b, from) => { for (let i = from; i <= b.length - 4; i++) if (END.every((x, k) => b[i + k] === x)) return i; return -1; };
  function frames(got) {
    let b = new Uint8Array(0);
    return chunk => {
      const n = new Uint8Array(b.length + chunk.length); n.set(b); n.set(chunk, b.length); b = n;
      for (;;) {
        const h = find(b, 0); if (h < 0) { if (b.length > 1e4) throw new Error('Not video'); return; }
        const len = +(/content-length:\s*(\d+)/i.exec(String.fromCharCode(...b.subarray(0, h)))?.[1] || 0);
        if (!len || len > MOST) throw new Error('Not video');
        if (b.length < h + 4 + len) return;
        got(b.slice(h + 4, h + 4 + len)); b = b.slice(h + 4 + len);
      }
    };
  }
  if (typeof module === 'object') module.exports = { frames }; else root.frames = frames;
})(this);
