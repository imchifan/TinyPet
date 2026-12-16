"""One moving WebP out of many still ones: webp.py <folder> <out.webp> <pictures a second>. The files are called 0001_x_y.webp: each is laid over the ones
before it at x, y (even numbers), see-through where nothing has changed. The first one is the whole picture."""
import glob, os, struct, sys
folder, out, fps = sys.argv[1], sys.argv[2], float(sys.argv[3])
u24 = lambda n: struct.pack('<I', n)[:3]
chunk = lambda name, data: name + struct.pack('<I', len(data)) + data + b'\0' * (len(data) % 2)
frames, size = [], None
for path in sorted(glob.glob(folder + '/*.webp')):
    b = open(path, 'rb').read()
    assert b[:4] == b'RIFF' and b[8:12] == b'WEBP', path
    i, image = 12, b''
    while i < len(b):
        name, n = b[i:i + 4], struct.unpack('<I', b[i + 4:i + 8])[0]
        data = b[i + 8:i + 8 + n]
        if name in (b'ALPH', b'VP8 ', b'VP8L'): image += chunk(name, data)
        if name == b'VP8 ': mine = [v & 0x3FFF for v in struct.unpack('<HH', data[6:10])]
        i += 8 + n + n % 2
    size = size or mine
    x, y = map(int, os.path.basename(path)[:-5].split('_')[1:])
    frames.append((x, y, *mine, image))
w, h = size
t = [round(k * 1000 / fps) for k in range(len(frames) + 1)]
body = b'WEBP' + chunk(b'VP8X', bytes([0x12, 0, 0, 0]) + u24(w - 1) + u24(h - 1)) + chunk(b'ANIM', b'\xff\xff\xff\xff' + struct.pack('<H', 0))
for k, (x, y, fw, fh, image) in enumerate(frames): body += chunk(b'ANMF', u24(x // 2) + u24(y // 2) + u24(fw - 1) + u24(fh - 1) + u24(t[k + 1] - t[k]) + bytes([0 if k else 2]) + image)
open(out, 'wb').write(b'RIFF' + struct.pack('<I', len(body)) + body)
print(len(frames), 'pictures', w, 'x', h, round(len(body) / 1e6, 2), 'MB')
