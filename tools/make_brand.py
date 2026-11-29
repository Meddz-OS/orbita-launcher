"""Gera a identidade visual do Orbita: símbolo, logos, ícones e imagens para o GitHub."""
import math, os, subprocess
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'brand')
C = dict(space='#0B0D1A', surface='#151827', violet='#8B5CF6', pink='#EC4899', cyan='#22D3EE', star='#F4F5FB', mist='#9AA0B8')
POPPINS = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'

# ---------------------------------------------------------------- símbolo
CX = CY = 128; R = 58; RX = 112; RY = 38; ROT = -24; SW = 12
sat_t = math.radians(38)
SAT = (CX + RX * math.cos(sat_t), CY + RY * math.sin(sat_t))

def mark(uid, mono=None, size=256, x=0, y=0, scale=1.0, sw=SW, sat_r=11):
    """mono: None = cores da marca; '#fff' etc = uma cor só."""
    g1 = f'url(#{uid}p)' if not mono else mono
    g2 = f'url(#{uid}r)' if not mono else mono
    sat = C['cyan'] if not mono else mono
    defs = f'''
  <linearGradient id="{uid}p" x1="70" y1="70" x2="186" y2="186" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{C['violet']}"/><stop offset="1" stop-color="{C['pink']}"/></linearGradient>
  <linearGradient id="{uid}r" x1="16" y1="128" x2="240" y2="128" gradientUnits="userSpaceOnUse" gradientTransform="rotate({ROT} 128 128)"><stop offset="0" stop-color="{C['cyan']}"/><stop offset=".55" stop-color="{C['violet']}"/><stop offset="1" stop-color="{C['pink']}"/></linearGradient>
  <mask id="{uid}m" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
    <rect width="256" height="256" fill="#fff"/>
    <g transform="rotate({ROT} 128 128)"><path d="M{CX+RX} {CY} A{RX} {RY} 0 0 1 {CX-RX} {CY}" fill="none" stroke="#000" stroke-width="{sw+14}" stroke-linecap="round"/><circle cx="{SAT[0]:.2f}" cy="{SAT[1]:.2f}" r="{sat_r+9}" fill="#000"/></g>
    <path d="M114 100 L114 156 L160 128 Z" fill="#000" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
  </mask>'''
    body = f'''
  <g transform="translate({x} {y}) scale({scale})">
    <g transform="rotate({ROT} 128 128)"><path d="M{CX-RX} {CY} A{RX} {RY} 0 0 1 {CX+RX} {CY}" fill="none" stroke="{g2}" stroke-width="{sw}" stroke-linecap="round" opacity=".55"/></g>
    <circle cx="{CX}" cy="{CY}" r="{R}" fill="{g1}" mask="url(#{uid}m)"/>
    <g transform="rotate({ROT} 128 128)">
      <path d="M{CX+RX} {CY} A{RX} {RY} 0 0 1 {CX-RX} {CY}" fill="none" stroke="{g2}" stroke-width="{sw}" stroke-linecap="round"/>
      <circle cx="{SAT[0]:.2f}" cy="{SAT[1]:.2f}" r="{sat_r}" fill="{sat}"/>
    </g>
  </g>'''
    return defs, body

# ---------------------------------------------------------------- wordmark em curvas
def wordmark(text, height, tracking=-0.01):
    f = TTFont(POPPINS); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    asc = f['OS/2'].sxHeight  # usa altura-x para alinhar ao símbolo
    paths = []; x = 0
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        tp = TransformPen(pen, (1, 0, 0, -1, x, 0))
        gs[g].draw(tp)
        paths.append(pen.getCommands())
        x += gs[g].width + tracking * upm
    bp = BoundsPen(gs)
    for i, ch in enumerate(text): pass
    s = height / upm
    return ' '.join(paths), x * s, s, upm, f

def write(name, svg):
    p = os.path.join(OUT, name)
    open(p, 'w').write(svg)
    return p

def png(svg_path, out, w=None, h=None):
    args = ['rsvg-convert', svg_path, '-o', os.path.join(OUT, out)]
    if w: args += ['-w', str(w)]
    if h: args += ['-h', str(h)]
    subprocess.run(args, check=True)

# Símbolo sozinho (transparente)
d, b = mark('a')
mark_svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><defs>{d}</defs>{b}\n</svg>\n'
write('orbita-mark.svg', mark_svg)
for mono, nm in [('#FFFFFF', 'white'), ('#0B0D1A', 'black')]:
    d, b = mark('m' + nm, mono=mono)
    write(f'orbita-mark-{nm}.svg', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><defs>{d}</defs>{b}\n</svg>\n')

# Ícone de app (fundo arredondado)
d, b = mark('i', scale=0.86, x=17.9, y=17.9)
icon_svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><defs>{d}
  <radialGradient id="ibg" cx=".3" cy=".25" r=".95"><stop offset="0" stop-color="#22264A"/><stop offset=".6" stop-color="{C['space']}"/><stop offset="1" stop-color="#06070F"/></radialGradient></defs>
  <rect width="256" height="256" rx="58" fill="url(#ibg)"/>
  <rect x="1.5" y="1.5" width="253" height="253" rx="56.5" fill="none" stroke="#ffffff" stroke-opacity=".08" stroke-width="3"/>{b}
</svg>\n'''
icon_path = write('orbita-icon.svg', icon_svg)
d, b = mark('s', scale=1.04, x=-5, y=-5, sw=20, sat_r=16)
small_svg = icon_svg.split('<defs>')[0] + '<defs>' + d + icon_svg.split('<defs>')[1].split('</defs>')[0].split('<radialGradient id="ibg"')[0] + '<radialGradient id="ibg"' + icon_svg.split('<radialGradient id="ibg"')[1].split('</defs>')[0] + '</defs>' + '\n  <rect width="256" height="256" rx="58" fill="url(#ibg)"/>' + b + '\n</svg>\n'
small_path = write('orbita-icon-small.svg', small_svg)

# Logo horizontal
def lockup(name, text_color, mono=None, bg=None):
    H = 256; wm_h = 124
    paths, wm_w, s, upm, f = wordmark('orbita', wm_h)
    xh = f['OS/2'].sxHeight * s
    gap = 30; pad = 20 if not bg else 70
    W = int(pad + 256 + gap + wm_w + pad)
    # baseline: centraliza a altura-x no centro do símbolo
    base = 128 + xh / 2
    d, b = mark('l' + name, mono=mono, x=pad)
    rect = f'<rect width="{W}" height="{H}" fill="{bg}"/>' if bg else ''
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{d}</defs>{rect}{b}
  <g transform="translate({pad + 256 + gap} {base:.2f}) scale({s:.5f})" fill="{text_color}"><path d="{paths}"/></g>
</svg>\n'''
    return write(f'orbita-logo-{name}.svg', svg), W

logo_dark, LW = lockup('on-dark', C['star'])
logo_light, _ = lockup('on-light', C['space'])
lockup('white', '#FFFFFF', mono='#FFFFFF')
lockup('black', C['space'], mono=C['space'])

# PNGs
for s in [16, 24, 32, 48, 64, 128, 256, 512, 1024]:
    png(small_path if s <= 48 else icon_path, f'icon-{s}.png', w=s, h=s)
png(os.path.join(OUT, 'orbita-mark.svg'), 'orbita-mark-512.png', w=512, h=512)
png(logo_dark, 'orbita-logo-on-dark.png', h=256)
png(logo_light, 'orbita-logo-on-light.png', h=256)

# .ico do Windows (várias resoluções)
import struct
def write_ico(path, sizes):
    """ICO com uma imagem PNG por tamanho (formato aceito pelo Windows Vista+)."""
    blobs = [open(os.path.join(OUT, f'icon-{s}.png'), 'rb').read() for s in sizes]
    head = struct.pack('<HHH', 0, 1, len(sizes))
    off = 6 + 16 * len(sizes); entries = b''
    for s, b in zip(sizes, blobs):
        entries += struct.pack('<BBBBHHII', s % 256, s % 256, 0, 0, 1, 32, len(b), off)
        off += len(b)
    open(path, 'wb').write(head + entries + b''.join(blobs))
write_ico(os.path.join(OUT, 'orbita.ico'), [16, 24, 32, 48, 64, 128, 256])

# Imagem de prévia social do GitHub (1280x640) e banner do README (1600x480)
def banner(name, W, H, tagline):
    paths, wm_w, s0, upm, f = wordmark('orbita', 1)
    k = 0.42 * H / 256  # escala do lockup
    lw = LW * k
    x0 = (W - lw) / 2; y0 = H * 0.40 - 128 * k
    d, b = mark('b' + name)
    wm_h = 124; ss = wm_h / upm; xh = f['OS/2'].sxHeight * ss
    stars = ''.join(f'<circle cx="{(i*397)%W}" cy="{(i*211)%H}" r="{1 + (i%3)*0.6}" fill="#fff" opacity="{0.15 + (i%5)*0.08:.2f}"/>' for i in range(1, 90))
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{d}
  <radialGradient id="{name}g1" cx=".25" cy=".3" r=".7"><stop offset="0" stop-color="{C['violet']}" stop-opacity=".45"/><stop offset="1" stop-color="{C['violet']}" stop-opacity="0"/></radialGradient>
  <radialGradient id="{name}g2" cx=".8" cy=".85" r=".6"><stop offset="0" stop-color="{C['pink']}" stop-opacity=".35"/><stop offset="1" stop-color="{C['pink']}" stop-opacity="0"/></radialGradient></defs>
  <rect width="{W}" height="{H}" fill="{C['space']}"/><rect width="{W}" height="{H}" fill="url(#{name}g1)"/><rect width="{W}" height="{H}" fill="url(#{name}g2)"/>{stars}
  <g transform="translate({x0:.1f} {y0:.1f}) scale({k:.4f})">{b}
    <g transform="translate({20 + 256 + 30} {128 + xh/2:.2f}) scale({ss:.5f})" fill="{C['star']}"><path d="{paths}"/></g></g>
  <text x="{W/2}" y="{H*0.80:.0f}" text-anchor="middle" font-family="Inter" font-size="{H*0.055:.0f}" fill="{C['mist']}" letter-spacing="1">{tagline}</text>
</svg>\n'''
    p = write(f'{name}.svg', svg)
    png(p, f'{name}.png', w=W, h=H)

banner('github-social', 1280, 640, 'Toda a sua biblioteca de jogos, em tela cheia, no controle.')
banner('readme-banner', 1600, 480, 'Launcher em tela cheia para Steam, Epic, GOG, Xbox, emuladores e recomps')
print('ok', LW)
