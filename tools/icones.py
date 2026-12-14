"""Gera os ícones do app instalável (PWA) a partir do logo SVG embutido no index.html (v0.69).
Só biblioteca padrão: desenha o quadrado arredondado verde-azulado e a linha branca com 3x3 amostras por pixel
e grava PNG com zlib. Rodar: python3 tools/icones.py  (grava em icons/)."""
import math, pathlib, struct, zlib

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FUNDO = (0x0F, 0x8B, 0x8D)
LINHA = [(14, 44), (28, 30), (36, 38), (50, 20)]      # o mesmo traço do logo (viewBox 64)
TRACO = 6
SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f8b8d"/><path d="M14 44 L28 30 L36 38 L50 20" stroke="white" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
"""


def dist_seg(px, py, a, b):
    ax, ay = a; bx, by = b
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def dentro_ret(x, y, raio):
    """dentro do quadrado 0..64 com cantos de raio 'raio' (coordenadas do viewBox)"""
    if raio <= 0:
        return 0 <= x <= 64 and 0 <= y <= 64
    cx = min(max(x, raio), 64 - raio); cy = min(max(y, raio), 64 - raio)
    return math.hypot(x - cx, y - cy) <= raio


def desenhar(n, raio, escala=1.0):
    """n = lado em pixels; raio dos cantos (0 = quadrado cheio); escala do traço em volta do centro (área segura do ícone 'maskable')"""
    ss = 3
    linhas = []
    for j in range(n):
        lin = bytearray([0])
        for i in range(n):
            cob = 0; br = 0
            for sj in range(ss):
                for si in range(ss):
                    x = (i + (si + 0.5) / ss) * 64 / n; y = (j + (sj + 0.5) / ss) * 64 / n
                    if not dentro_ret(x, y, raio):
                        continue
                    cob += 1
                    ux = 32 + (x - 32) / escala; uy = 32 + (y - 32) / escala
                    if min(dist_seg(ux, uy, LINHA[k], LINHA[k + 1]) for k in range(3)) <= TRACO / 2:
                        br += 1
            tot = ss * ss
            if cob == 0:
                lin += bytes((0, 0, 0, 0)); continue
            f = br / cob
            cor = [round(c + (255 - c) * f) for c in FUNDO]
            lin += bytes((*cor, round(255 * cob / tot)))
        linhas.append(bytes(lin))
    return b''.join(linhas)


def png(n, dados):
    def bloco(tipo, conteudo):
        return struct.pack('>I', len(conteudo)) + tipo + conteudo + struct.pack('>I', zlib.crc32(tipo + conteudo) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + bloco(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 6, 0, 0, 0)) + bloco(b'IDAT', zlib.compress(dados, 9)) + bloco(b'IEND', b'')


def main():
    pasta = RAIZ / 'icons'; pasta.mkdir(exist_ok=True)
    (pasta / 'icon.svg').write_text(SVG)
    for nome, n, raio, esc in [('icon-192.png', 192, 14, 1.0), ('icon-512.png', 512, 14, 1.0), ('icon-maskable-512.png', 512, 0, 0.8), ('apple-touch-icon.png', 180, 0, 1.0)]:
        (pasta / nome).write_bytes(png(n, desenhar(n, raio, esc)))
        print(nome, n)


if __name__ == '__main__':
    main()
