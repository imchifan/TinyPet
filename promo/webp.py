"""One moving WebP out of many still ones: webp.py <folder with 0001.webp …> <out.webp> <pictures a second>"""
import glob, struct, sys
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
        if name == b'VP8 ': size = [v & 0x3FFF for v in struct.unpack('<HH', data[6:10])]
        i += 8 + n + n % 2
    frames.append(image)
w, h = size
t = [round(k * 1000 / fps) for k in range(len(frames) + 1)]
body = b'WEBP' + chunk(b'VP8X', bytes([2, 0, 0, 0]) + u24(w - 1) + u24(h - 1)) + chunk(b'ANIM', b'\xff\xff\xff\xff' + struct.pack('<H', 0))
for k, f in enumerate(frames): body += chunk(b'ANMF', u24(0) + u24(0) + u24(w - 1) + u24(h - 1) + u24(t[k + 1] - t[k]) + bytes([2]) + f)
open(out, 'wb').write(b'RIFF' + struct.pack('<I', len(body)) + body)
print(len(frames), 'pictures', w, 'x', h, round(len(body) / 1e6, 2), 'MB')
