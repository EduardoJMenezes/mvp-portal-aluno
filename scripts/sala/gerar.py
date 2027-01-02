"""
Grava a parede, o piso e o Rodrigo parado da sala de estudo. Precisa de Python 3.10+ e Pillow: python -B scripts/sala/gerar.py.

O Rodrigo fica fora da parede porque se mexe: `rodrigo.png` é uma tira de 7 quadros de 72x97. Daqui sai só o
primeiro, ele parado; os outros seis (apontar para a lousa) foram desenhados pelo Codex e ficam como estão.
"""
import math
from pathlib import Path

from pinceis import *
import base as av
import corpo
from rosto import PARTES
from roupas import ROUPAS

MEIO = L//2 - 156   # o miolo de 312 px que o celular mostra
DESTINO = Path(__file__).resolve().parents[2] / 'frontend/components/sala'


def parede():
    with Peca(borda=None) as p:
        p.rect('#6c93e4', 0, 0, L, CHAO-1)
        p.rect('#5b80d6', 0, 0, L, 5)
        p.rect('#6389dd', 0, 6, L, 9)
        # Lambri de madeira pintada no azul da marca.
        p.rect('#3457b4', 0, 86, L, CHAO-1)
        p.rect('#8db2f5', 0, 84, L)
        p.rect('#4a70cc', 0, 85, L, 87)
        p.rect('#26408f', 0, 88, L)
        for x in range(0, L, 32):
            p.rect('#2a489c', x+3, 92, x+28, 112)
            p.rect('#3a60c0', x+4, 93, x+28, 112)
            p.rect('#4b73d3', x+4, 112, x+28)
        p.rect('#1d2f70', 0, 115, L, 121)
        p.rect('#4a70cc', 0, 115, L)
        p.rect('#2b4699', 0, 116, L, 118)
        p.rect(ink, 0, 121, L)
    # Sombra da parede no piso.
    s = Image.new('RGBA', (L, A))
    d = ImageDraw.Draw(s)
    d.rectangle((0, CHAO, L, CHAO+3), (33, 25, 51, 70))
    d.rectangle((0, CHAO+4, L, CHAO+6), (33, 25, 51, 30))
    cena.alpha_composite(s)


def sombra(x, r, y):
    """Sombra de contato no piso."""
    s = Image.new('RGBA', (L, A))
    d = ImageDraw.Draw(s)
    d.rectangle((x+2, y-1, r-2, y+2), (33, 25, 51, 80))
    d.rectangle((x, y, r, y+1), (33, 25, 51, 80))
    cena.alpha_composite(s)


def brilho(cx, cy, raio, cor, forca):
    """Luz em degraus, como o resto da arte."""
    for k in (3, 2, 1):
        s = Image.new('RGBA', (L, A))
        r = raio*k//3
        ImageDraw.Draw(s).ellipse((cx-r, cy-r, cx+r, cy+r), cor + (forca,))
        cena.alpha_composite(s)


# --- miolo ---------------------------------------------------------------------------------------

def tabela_periodica(x, y):
    with Peca(x, y) as p:
        p.rect(ice, 0, 0, 95, 57)
        p.rect(white, 0, 0, 94, 55)
        p.rect(wood, 0, -3, 95, -1)
        p.rect(oak, 0, -3, 95)
        p.rect(wood, 0, 58, 95, 59)
    with Peca(x+3, y+3, None) as p:
        bloco = {'s': ('#ff7a6b', '#d9485c'), 'd': ('#ffcf4d', '#ee9a2c'),
                 'p': ('#4fb7ff', '#2a7fe0'), 'f': ('#58d68a', '#22a06b'), 'g': ('#b98cff', '#8450d8')}
        def casa(c, l, b):
            px, py = c*5, l*5 + (2 if l > 6 else 0)
            p.rect(bloco[b][1], px, py, px+3, py+3)
            p.rect(bloco[b][0], px, py, px+2, py+2)
        for l in range(7):
            for c in range(18):
                if l == 0 and 0 < c < 17 or l in (1, 2) and 1 < c < 12:
                    continue
                casa(c, l, 'g' if c == 17 else 's' if c < 2 else 'd' if c < 12 else 'p')
        for l in (7, 8):
            for c in range(3, 17):
                casa(c, l, 'f')
        # O carbono, em destaque, ampliado ao lado.
        p.rect(ink, 26, 0, 38, 12)
        p.rect(gold, 27, 1, 37, 11)
        p.rect(lemon, 27, 1, 36, 10)
        p.texto(ink, 30, 4, 'C')
        p.path(mist, 40, 6, 58, 6)
        p.rect(ink, 64, 4, 69, 9)
        p.rect(lemon, 65, 5, 68, 8)


def letreiro(cx, cy):
    """O Q da marca, em neon."""
    brilho(cx, cy, 27, (63, 192, 255), 42)
    with Peca(cx-16, cy-16) as p:
        for i, c in enumerate((m1, m2, m3)):
            p.oval(c, i//2, i//2, 31-i, 31-i, c)
        p.oval(m3, 2, 2, 28, 28, m3)
        p.poly(m3, 20, 26, 26, 20, 32, 26, 32, 29, 29, 32, 26, 32)
        p.poly(m4, 23, 26, 26, 23, 31, 27, 31, 29, 29, 31, 27, 31)
        p.path(m4, 3, 17, 4, 10, 10, 4, 17, 3)
        p.path(m5, 5, 12, 8, 7, 12, 5)
        p.oval(m0, 7, 7, 23, 23, '#12275f')
    with Peca(cx-16, cy-16, None) as p:
        # O erlenmeyer inclinado do logo.
        p.poly(ice, 12, 11, 15, 10, 17, 14, 21, 17, 19, 20, 14, 21, 12, 20, 14, 16)
        p.poly(m3, 13, 17, 20, 16, 20, 19, 15, 21, 12, 20)
        p.rect(m4, 14, 17, 18)
        p.rect(white, 11, 10, 14)
        p.rect(m5, 15, 12)


def lousa(x, y):
    with Peca(x, y) as p:
        p.rect(wood, 0, 0, 137, 71)
        p.rect(oak, 0, 0, 136, 69)
        p.rect(maple, 0, 0, 136)
        p.rect(maple, 0, 0, 0, 69)
        p.rect(walnut, 3, 3, 134, 67)
        p.rect('#123f4b', 4, 4, 133, 66)
        p.rect('#185562', 5, 5, 133, 66)
        # Giz apagado.
        p.poly('#1f6370', 10, 50, 60, 36, 74, 42, 30, 60)
        p.poly('#1f6370', 84, 30, 126, 24, 128, 32, 96, 40)
        # Calha com giz e apagador.
        p.rect(wood, 8, 72, 130, 74)
        p.rect(maple, 8, 72, 130)
    with Peca(x, y, None) as p:
        p.rect(white, 18, 71, 24)
        p.rect(rose, 28, 71, 32)
        p.rect(m3, 100, 69, 112, 70)
        p.rect(ice, 100, 71, 112)
        giz, azul, ouro = '#f1f7ee', '#8fe3ff', '#ffe08a'
        p.texto(giz, 9, 12, 'NÃO SE PRECIPITE,')
        p.texto(ouro, 9, 24, 'FAÇA PARTE DESSA')
        p.texto(ouro, 9, 35, 'SOLUÇÃO!')
        p.path(ouro, 10, 42, 24, 42, 30, 41, 44, 42)
        # Anel de benzeno com OH.
        def anel(cx, cy, c):
            p.path(c, cx, cy-9, cx+8, cy-5, cx+8, cy+5, cx, cy+9, cx-8, cy+5, cx-8, cy-5, cx, cy-9)
            p.oval(c, cx-4, cy-4, cx+4, cy+4)
        anel(104, 50, azul)
        p.path(azul, 113, 45, 117, 42)
        p.texto(azul, 119, 37, 'OH')
        # Erlenmeyer de giz, e o precipitado no fundo.
        p.path(giz, 69, 34, 69, 40, 62, 53, 82, 53, 75, 40, 75, 34)
        p.path(giz, 67, 33, 77, 33)
        p.path(azul, 67, 44, 77, 44)
        for a, b in ((71, 46), (74, 48), (69, 49), (72, 50)):
            p.rect(ouro, a, b)
        p.rect(ouro, 65, 51, 79, 52)
        p.texto(giz, 10, 56, '2H2+O2')
        p.path(giz, 42, 58, 51, 58)
        p.path(giz, 49, 56, 51, 58, 49, 60)
        p.texto(giz, 56, 56, '2H2O')


CORES_DAS_CAMADAS = {   # sombra, cor, luz
    'K': ('#9e2648', '#e43e48', '#ff9271'), 'L': ('#a84a1c', '#f0862e', '#ffc46b'),
    'M': ('#b07410', '#f2b822', '#fff08a'), 'N': ('#0c6b55', '#1fb37a', '#8df0a8'),
    'O': ('#14478f', '#2b86f0', '#8fd4ff'), 'P': ('#4b2b96', '#8452e0', '#cba4ff'),
    'Q': ('#0a1a4a', '#16409f', '#3fc0ff'),
}


def apostilas(x, y):
    """As sete camadas do curso, uma apostila por letra, na estante baixa."""
    sombra(x-3, x+123, y+47)
    with Peca(x, y) as p:
        p.rect(walnut, 0, 0, 119, 46)
        p.rect(wood, 1, 0, 118, 45)
        p.rect(maple, 0, 0, 119, 2)
        p.rect(butter, 0, 0, 119)
        p.rect(oak, 0, 3, 119)
        p.rect(dark, 4, 6, 115, 40)
        p.rect('#4b2a3e', 4, 6, 115, 8)
        p.rect(oak, 2, 41, 117, 43)
        p.rect(maple, 2, 41, 117)
    with Peca(x, y, None) as p:
        for i, (letra, (s, c, l)) in enumerate(CORES_DAS_CAMADAS.items()):
            a = 6 + i*13
            alto = 10 if i % 3 else 9
            p.rect(ink, a-1, alto-1, a+12, 40)
            p.rect(s, a, alto, a+11, 40)
            p.rect(c, a, alto, a+9, 40)
            p.rect(l, a, alto, a+1, 39)
            p.rect(l, a, alto, a+9)
            p.rect(s, a, 34, a+11, 35)
            p.rect(white, a+2, 15, a+9, 24)
            p.texto(s, a+3, 17, letra)
            p.rect(l, a+4, 29, a+7, 30)
        # A última, caída para o lado.
        p.poly(ink, 98, 40, 103, 14, 113, 16, 109, 40)
        p.poly(m2, 99, 40, 104, 15, 112, 17, 108, 40)
        p.path(m4, 99, 39, 104, 16)
        p.poly(white, 103, 24, 109, 25, 108, 31, 102, 30)


def vidrarias(x, y):
    """A bancada do professor."""
    sombra(x-3, x+99, y+47)
    with Peca(x, y) as p:
        p.rect('#1c2f6e', 2, 6, 93, 46)
        p.rect('#dfe8fa', 3, 6, 92, 44)
        p.rect(white, 3, 6, 90, 8)
        p.rect('#b9c8ea', 3, 42, 92, 44)
        p.rect(navy, 0, 0, 95, 5)
        p.rect(steel, 0, 0, 95, 1)
        p.rect(mist, 0, 0, 70)
    with Peca(x, y, None) as p:
        for a in (4, 34, 64):
            p.rect('#8fa4d4', a, 10, a+27, 40)
            p.rect('#cfdbf5', a+1, 11, a+27, 40)
            p.rect('#eef4ff', a+1, 11, a+26, 12)
            p.rect('#eef4ff', a+1, 11, a+1, 39)
            p.rect(navy, a+10, 16, a+18, 17)
            p.rect(steel, a+10, 16, a+18)


def maca(x, y):
    with Peca(x, y) as p:
        p.rows(red, -8, (2, 4, 7, 9), (1, 10), (0, 11), (0, 11), (0, 11), (1, 10), (1, 10), (2, 4, 6, 9))
        p.rows(rose, -7, (2, 4), (1, 3), (1, 2))
        p.rect(jade, 6, -11, 8, -10)
        p.rect(walnut, 5, -10, 5, -8)


def erlenmeyer(x, y, fundo, cor, luz):
    """Base em (x, y), 21 px de largura."""
    with Peca(x, y) as p:
        p.rows('#8cdbe4', -25, (7, 13), (8, 12), *[(8, 12)]*6, (7, 13), (6, 14), (6, 14), (5, 15), (5, 15),
               (4, 16), (4, 16), (3, 17), (3, 17), (2, 18), (2, 18), (1, 19), (1, 19), (0, 20), (0, 20), (0, 20), (1, 19))
        p.rows(fundo, -13, (4, 16), (4, 16), (3, 17), (3, 17), (2, 18), (2, 18), (1, 19), (1, 19), (0, 20), (0, 20), (0, 20), (1, 19))
        p.rows(cor, -12, (4, 14), (3, 15), (3, 15), (2, 16), (2, 16), (1, 17), (1, 17), (0, 17), (0, 17), (1, 16))
        p.rect(luz, 4, -13, 16)
    with Peca(x, y, None) as p:
        p.rect(white, 7, -25, 13)
        p.rect(ice, 9, -24, 9, -18)
        p.path(white, 7, -15, 3, -7)
        p.rect(white, 2, -5, 2, -3)
        p.rect(luz, 9, -8)
        p.rect(luz, 12, -5, 13, -4)
        p.rect(luz, 7, -4)
        p.rect(luz, 11, -10)


def bequer(x, y, fundo, cor, luz):
    with Peca(x, y) as p:
        p.rect('#8cdbe4', 0, -18, 15, 0)
        p.rect('#d5ffff', 0, -18, 5, -10)
        p.rect(ice, -1, -18, 15)
        p.rect(fundo, 0, -11, 15, 0)
        p.rect(cor, 0, -11, 13, -1)
        p.rect(luz, 0, -11, 15)
    with Peca(x, y, None) as p:
        p.rect(white, 2, -16, 2, -3)
        for k in (-15, -12, -9, -6, -3):
            p.rect(white, 12, k, 14)
        p.rect(luz, 6, -7)
        p.rect(luz, 9, -4)


def tubos(x, y):
    """Suporte com quatro tubos de ensaio."""
    with Peca(x, y) as p:
        for i, (c, l) in enumerate(((red, rose), (orange, lemon), (jade, mint), (iris, lilac))):
            a = 2+i*6
            p.rect('#c8f4f6', a, -19, a+2, -3)
            p.rect(c, a, -12+i % 2*3, a+2, -3)
            p.rect(l, a, -12+i % 2*3, a, -4)
        p.rect(oak, 0, -11, 24, -9)
        p.rect(maple, 0, -11, 24)
        p.rect(oak, 0, -2, 24, 0)
        p.rect(maple, 0, -2, 24)
        p.rect(wood, 0, -11, 0, 0)
        p.rect(wood, 24, -11, 24, 0)


def careca():
    """A cabeça do Rodrigo: raspada dos lados, barba cheia e sorriso."""
    av.layer('raspado', border=None)
    fio, claro = '#5a3a35', '#8a5543'
    av.rows(claro, 12, (19, 20, 43, 44), (19, 20, 43, 44), (19, 20, 43, 44), (19, 19, 44, 44))
    av.rows(fio, 13, (18, 19, 44, 45), (18, 19, 44, 45), (18, 19, 44, 45), (18, 19, 44, 45), (18, 19, 44, 45),
            (18, 19, 44, 45), (19, 19, 44, 44), (19, 19, 44, 44))
    av.path(av.sun, 25, 8, 31, 7)
    av.rect(av.sun, 24, 9, 29)
    av.rect(av.peach, 23, 10, 36, 11)
    av.finish()
    av.layer('barba', border=None)
    b0, b1, b2 = '#1d1626', '#33252f', '#54393c'
    av.rows(b1, 24, (19, 20, 43, 44), (19, 21, 42, 44), (19, 22, 41, 44), (20, 25, 38, 43), (20, 43), (21, 42), (21, 42),
            (22, 41), (23, 40), (25, 38), (27, 36))
    av.rows(b0, 28, (40, 43), (39, 42), (38, 42), (36, 41), (33, 40), (29, 38), (28, 36))
    av.rows(b2, 27, (21, 23), (22, 25), (23, 25), (24, 26))
    av.rect(b1, 26, 27, 37)
    av.rect(av.tan, 30, 26, 33)
    # Sorriso largo.
    av.rect(av.lip, 27, 29, 36)
    av.rect(white, 28, 29, 35)
    av.rect(av.lip, 29, 30, 34)
    av.finish()
    # Sobrancelha escura e cheia.
    av.layer('sobrancelha', border=None)
    av.rect(av.peach, 22, 16, 40, 20)
    av.rows(b1, 17, (24, 27, 36, 39), (22, 28, 35, 41))
    av.finish()


def rodrigo():
    tronco, mangas = ROUPAS['camiseta']
    cores = {}
    for slots, rampa in ((av.PELE, av.PELES['p3']), (av.CABELO, av.CORES_DO_CABELO['preto']),
                         (av.MALHA, '3b3848 25222f 191624 625d78'),
                         (av.IRIS, av.CORES_DOS_OLHOS['castanho'])):
        cores.update(zip(slots, ('#'+c for c in rampa.split())))
    boneco = Image.new('RGBA', (64, 96))
    for fn, *args in ((corpo.pernas,), (tronco, av.PADRAO, False), (corpo.pescoco,), (mangas, av.PADRAO, False),
                      (corpo.maos_em_pe,), (corpo.cabeca,), (PARTES['olhos']['normal'],), (careca,)):
        boneco.alpha_composite(av.desenhar(fn, *args))
    px = boneco.load()
    troca = {tuple(int(k[i:i+2], 16) for i in (1, 3, 5)): tuple(int(v[i:i+2], 16) for i in (1, 3, 5)) for k, v in cores.items()}
    for j in range(96):
        for i in range(64):
            r, g, b, a = px[i, j]
            if a and (r, g, b) in troca:
                px[i, j] = troca[r, g, b] + (255,)
    # Relógio preto, como o dele.
    d = ImageDraw.Draw(boneco)
    d.rectangle((12, 55, 16, 56), navy)
    d.rectangle((13, 54, 15, 57), ink)
    d.point((14, 55), m4)
    return boneco


# --- laterais ------------------------------------------------------------------------------------

def janela(x, y):
    with Peca(x, y) as p:
        p.rect('#dbe6fb', 0, 0, 79, 65)
        p.rect(white, 0, 0, 78, 1)
        p.rect('#a9bce6', 78, 1, 79, 65)
        p.rect(ink, 4, 4, 75, 60)
        for k, c in enumerate(('#4fa8f5', '#6bbcfb', '#8dd0ff', '#b5e4ff', '#ffe9c4', '#ffd29a')):
            p.rect(c, 5, 5+k*9, 74, 59)
        # Nuvens
        p.rows(white, 17, (17, 25), (14, 30), (11, 33), (10, 35))
        p.rect('#d4efff', 12, 21, 35)
        p.rows(white, 30, (54, 61), (50, 66), (48, 69))
        p.rect('#d4efff', 50, 33, 69)
        # Morros e prédios
        p.poly('#5fa9c9', 5, 50, 18, 42, 31, 49, 46, 40, 60, 48, 74, 43, 74, 59, 5, 59)
        p.poly('#3b8a8f', 5, 55, 22, 49, 40, 56, 58, 50, 74, 55, 74, 59, 5, 59)
        for a, b in ((27, 46), (33, 42), (61, 44)):
            p.rect('#4a6fb5', a, b, a+5, 59)
            p.rect('#7fa2dd', a, b, a+1, 59)
            for k in range(b+3, 58, 4):
                p.rect(lemon, a+3, k, a+4)
        # Caixilhos e reflexo
        p.rect(white, 38, 4, 41, 60)
        p.rect('#a9bce6', 41, 4, 41, 60)
        p.rect(white, 4, 35, 75, 37)
        p.rect('#a9bce6', 4, 37, 75)
        p.rect('#eef4ff', -3, 66, 82, 69)
        p.rect('#a9bce6', -3, 69, 82)
    s = Image.new('RGBA', (L, A))
    d = ImageDraw.Draw(s)
    for a in (8, 15):
        d.polygon([(x+a+14, y+5), (x+a+18, y+5), (x+a, y+34), (x+a-4, y+34)], (255, 255, 255, 70))
        d.polygon([(x+a+50, y+5), (x+a+54, y+5), (x+a+36, y+34), (x+a+32, y+34)], (255, 255, 255, 70))
    cena.alpha_composite(s)


def planta(x, y):
    with Peca(x, y) as p:
        for c, f in ((teal, 1), (jade, 0)):
            p.poly(c, 9+f, -16, 1+f, -34, 12+f, -24)
            p.poly(c, 11+f, -16, 8+f, -42, 16+f, -26)
            p.poly(c, 13+f, -16, 24+f, -38, 19+f, -20)
            p.poly(c, 8+f, -14, -4+f, -24, 8+f, -20)
            p.poly(c, 14+f, -14, 28+f, -25, 18+f, -14)
        p.path(lime, 4, -30, 9, -20)
        p.path(lime, 10, -36, 12, -22)
        p.path(lime, 22, -34, 15, -20)
        p.path(lime, 0, -22, 7, -18)
        p.path(lime, 25, -24, 17, -16)
        p.rows(m1, -15, (2, 21), (2, 21), (2, 21), (3, 20), (3, 20), (3, 20), (4, 19), (4, 19), (4, 19), (4, 19), (5, 18),
               (5, 18), (5, 18), (6, 17), (6, 17))
        p.rows(m2, -15, (2, 17), (2, 17), (2, 17), (3, 15), (3, 15), (3, 15), (4, 14), (4, 14), (4, 14), (4, 14), (5, 13), (5, 13), (5, 13))
        p.rect(m4, 2, -15, 18)
        p.rect(m4, 4, -12, 4, -8)


def armario(x, y):
    """Armário de reagentes, com portas de vidro."""
    sombra(x-3, x+74, y+107)
    with Peca(x, y) as p:
        p.rect('#1c2f6e', 0, 0, 71, 106)
        p.rect('#eef4ff', 1, 1, 69, 104)
        p.rect(white, 1, 1, 69, 3)
        p.rect('#b9c8ea', 67, 4, 70, 104)
        p.rect(ink, 4, 7, 65, 72)
        p.rect('#1f3a80', 5, 8, 64, 71)
        for k in (28, 50, 71):
            p.rect('#dfe8fa', 5, k, 64, k+1)
            p.rect('#8fa4d4', 5, k+1, 64)
        p.rect('#cfdbf5', 5, 77, 33, 101)
        p.rect('#cfdbf5', 36, 77, 64, 101)
        p.rect(navy, 29, 86, 30, 92)
        p.rect(navy, 39, 86, 40, 92)
    with Peca(x, y) as p:
        frascos = (((red, rose), (gold, lemon), (jade, lime), (m2, m4)),
                   ((iris, lilac), (orange, gold), (m3, m5), (red, rose)),
                   ((jade, mint), (m2, m4), (grape, iris), (gold, lemon)))
        for l, linha in enumerate(frascos):
            for c, (cor, luz) in enumerate(linha):
                a, b = 8+c*14, 27+l*22 - (1 if l == 2 else 0)
                if (c+l) % 2:  # frasco âmbar com rótulo
                    p.rect(walnut, a+3, b-15, a+6, b-13)
                    p.rect(cor, a, b-11, a+9, b)
                    p.rect(luz, a, b-11, a+1, b-1)
                    p.rect(white, a+2, b-8, a+8, b-3)
                    p.rect(cor, a+4, b-6, a+6, b-5)
                else:          # balão de fundo redondo
                    p.rect('#c8f4f6', a+4, b-14, a+5, b-9)
                    p.oval(cor, a, b-9, a+9, b, cor)
                    p.rows('#c8f4f6', b-8, (a+2, a+7), (a+1, a+8))
                    p.rect(luz, a+1, b-6, a+8)
                    p.rect(white, a+2, b-4, a+2, b-3)
    with Peca(x, y, None) as p:
        p.rect('#dfe8fa', 34, 7, 35, 72)
    s = Image.new('RGBA', (L, A))
    d = ImageDraw.Draw(s)
    for a in (12, 42):
        d.polygon([(x+a+12, y+8), (x+a+17, y+8), (x+a-2, y+70), (x+a-7, y+70)], (255, 255, 255, 46))
    cena.alpha_composite(s)


def bancada_da_janela(x, y):
    sombra(x-3, x+95, y+43)
    with Peca(x, y) as p:
        p.rect(walnut, 2, 5, 89, 42)
        p.rect(wood, 3, 5, 88, 41)
        p.rect(oak, 3, 7, 44, 39)
        p.rect(oak, 47, 7, 87, 39)
        p.rect('#b85432', 5, 9, 43, 38)
        p.rect('#b85432', 49, 9, 86, 38)
        p.rect(butter, 22, 13, 27)
        p.rect(butter, 65, 13, 70)
        p.rect(maple, 0, 0, 91, 4)
        p.rect(butter, 0, 0, 91)
        p.rect(oak, 0, 4, 91)


def microscopio(x, y):
    with Peca(x, y) as p:
        p.rect(navy, 0, -3, 19, 0)
        p.rect(steel, 0, -3, 17)
        p.poly(navy, 13, -4, 18, -4, 18, -17, 12, -24, 9, -22, 14, -15)
        p.poly(ice, 1, -27, 5, -30, 13, -17, 9, -14)
        p.path(white, 2, -27, 9, -16)
        p.rect(ink, 0, -30, 3, -28)
        p.rect(mist, 8, -14, 11, -11)
        p.rect(navy, 3, -9, 15, -8)
        p.rect(m4, 6, -10, 12)
        p.rect(gold, 15, -13, 17, -11)


def molecula(x, y):
    """Metano de bolinhas, pendurado no teto."""
    with Peca(x, y, None) as p:
        p.rect(navy, 17, -y, 17, 8)
    with Peca(x, y) as p:
        for a, b in ((4, 6), (31, 9), (8, 30), (29, 31)):
            p.d.line([(x+17, y+18), (x+a+3, y+b+2)], fill=mist, width=3)
        p.bola(10, 11, 15, m1, m2, m5)
        for a, b in ((0, 3), (27, 5), (4, 27), (26, 27)):
            p.bola(a, b, 9, '#a9bce6', white, white)


def poster_atomo(x, y):
    """O curso é um átomo: uma camada por letra, de K a Q."""
    with Peca(x, y) as p:
        p.rect(m0, 0, 0, 83, 81)
        p.rect('#0f2463', 2, 2, 81, 79)
    with Peca(x, y, None) as p:
        cx, cy = 37, 42
        for i, (_, cor, luz) in enumerate(reversed(CORES_DAS_CAMADAS.values())):
            r = 30 - i*4
            p.oval(luz if i == 0 else cor, cx-r, cy-r, cx+r, cy+r)
        p.bola(cx-3, cy-3, 7, orange, gold, lemon)
        for i, (letra, (_, _, luz)) in enumerate(CORES_DAS_CAMADAS.items()):
            r, g = 6+i*4, math.radians(-60+i*77)
            a, b = round(cx+r*math.cos(g)), round(cy+r*math.sin(g))
            p.rect(luz, a-1, b-1, a+1, b+1)
            p.rect(white, a-1, b-1)
            p.texto(luz, 75, 16+i*8, letra)
        p.texto(white, 5, 6, 'O CURSO É')
        p.texto(m4, 5, 74, 'UM ÁTOMO')


def caixa(x, y):
    """A caixa de apostilas que chega em casa."""
    sombra(x-3, x+39, y)
    with Peca(x, y) as p:
        p.rect('#b9773f', 0, -26, 35, -1)
        p.rect('#d99a5b', 0, -26, 33, -2)
        p.poly('#eebd80', 0, -27, 4, -32, 31, -32, 35, -27)
        p.rect('#f6d9a8', 15, -32, 20, -16)
        for a, c, l in ((7, red, rose), (17, jade, mint), (24, iris, lilac)):
            p.rect(c, a, -38, a+5, -29)
            p.rect(l, a, -38, a+5)
    with Peca(x, y, None) as p:
        p.oval(m2, 12, -19, 23, -8, white)
        p.oval(m2, 13, -18, 22, -9)
        p.rect(m2, 21, -9, 24, -7)


def relogio(x, y):
    with Peca(x, y) as p:
        p.oval(m1, 0, 0, 24, 24, m1)
        p.oval(m3, 0, 0, 23, 23, m2)
        p.oval(ice, 3, 3, 21, 21, white)
    with Peca(x, y, None) as p:
        for a, b in ((12, 4), (12, 20), (4, 12), (20, 12)):
            p.rect(navy, a, b)
        p.path(ink, 12, 12, 12, 6)
        p.path(ink, 12, 12, 16, 14)
        p.path(red, 12, 12, 8, 16)
        p.rect(ink, 11, 11, 12, 12)


def camisa(x, y):
    """A camisa do curso, no cabide."""
    with Peca(x, y) as p:
        p.rect(gold, 22, -6, 23, -2)
        p.poly(oak, 10, 3, 22, -2, 35, 3, 35, 4, 10, 4)
        p.poly(m1, 13, 2, 18, 1, 27, 1, 32, 2, 44, 10, 40, 20, 34, 17, 34, 46, 11, 46, 11, 17, 5, 20, 1, 10)
        p.poly(m2, 13, 2, 18, 1, 27, 1, 31, 3, 31, 42, 12, 44, 12, 15, 5, 18, 2, 11)
        p.path(m3, 3, 11, 13, 3, 18, 2)
        p.path(m3, 13, 16, 13, 42)
        p.rows(m0, 1, (18, 27), (19, 26), (20, 25), (21, 24))
    with Peca(x+15, y+12, None) as p:
        p.oval(white, 0, 0, 13, 13, white)
        p.oval(m2, 3, 3, 10, 10, m2)
        p.poly(white, 9, 10, 11, 9, 15, 13, 15, 15, 13, 15)
        p.rect(m5, 6, 6, 7, 8)


def destilacao(x, y):
    """Destilação simples na bancada: manta, balão, condensador e o frasco que recebe."""
    sombra(x-3, x+111, y+43)
    with Peca(x, y) as p:
        p.rect('#1c2f6e', 2, 5, 105, 42)
        p.rect('#dfe8fa', 3, 5, 104, 40)
        p.rect('#b9c8ea', 3, 38, 104, 40)
        for a in (5, 39, 73):
            p.rect('#8fa4d4', a, 9, a+30, 36)
            p.rect('#cfdbf5', a+1, 10, a+30, 36)
            p.rect('#eef4ff', a+1, 10, a+29, 11)
            p.rect(navy, a+12, 14, a+19, 15)
        p.rect(navy, 0, 0, 107, 4)
        p.rect(steel, 0, 0, 107, 1)
        p.rect(mist, 0, 0, 80)
    with Peca(x, y) as p:
        # Haste e garra
        p.rect(steel, 6, -52, 7, -1)
        p.rect(mist, 6, -52, 6, -1)
        p.rect(navy, 2, -2, 16, -1)
        p.rect(steel, 7, -27, 19, -26)
        # Bico de Bunsen
        p.rect(steel, 20, -9, 23, -2)
        p.rect(mist, 20, -9, 21, -2)
        p.rect(navy, 16, -2, 27, -1)
    with Peca(x, y, '#1e5be0') as p:
        p.rows(m4, -15, (21, 22), (21, 22), (20, 23), (20, 23), (20, 23), (21, 22))
        p.rect(white, 21, -12, 22, -11)
    with Peca(x, y) as p:
        # Balão
        p.rect('#c8f4f6', 20, -48, 23, -32)
        p.oval('#8cdbe4', 12, -34, 31, -17, '#8cdbe4')
        p.rows(red, -26, (12, 31), (12, 31), (13, 30), (13, 30), (14, 29), (15, 28), (17, 26), (19, 24))
        p.rect(rose, 12, -26, 31)
        p.rect(white, 15, -31, 16, -28)
        p.rect(lemon, 20, -23)
        p.rect(lemon, 24, -21)
        # Saída e condensador, descendo para a direita
        p.poly('#c8f4f6', 20, -48, 25, -50, 80, -25, 80, -21, 24, -46, 20, -44)
        p.poly(m2, 33, -49, 36, -51, 72, -34, 70, -25, 66, -25, 32, -41)
        p.poly(m4, 35, -48, 37, -49, 69, -34, 68, -31, 34, -45)
        p.path(white, 37, -48, 67, -34)
        p.path(m5, 34, -44, 67, -28)
        p.rect(mist, 40, -53, 41, -48)
        p.rect(mist, 62, -29, 63, -22)
        p.rect('#c8f4f6', 79, -25, 81, -16)
    erlenmeyer(x+72, y-1, m1, m3, m5)
    with Peca(x, y, None) as p:
        p.rect(m5, 82, -14)
        p.rect(m4, 82, -19, 82, -18)


def jalecos(x, y):
    with Peca(x, y) as p:
        p.rect(oak, -4, 0, 50, 4)
        p.rect(maple, -4, 0, 50)
        for a in (10, 38):
            p.rect(gold, a, 5, a+1, 7)
        p.poly(mist, 4, 12, 9, 8, 14, 8, 20, 12, 23, 40, 19, 41, 19, 60, 3, 60, 3, 41, -1, 40)
        p.poly(white, 4, 12, 9, 8, 13, 8, 17, 12, 17, 58, 4, 58, 4, 40, 0, 38)
        p.path(mist, 11, 14, 11, 58)
        p.path(mist, 4, 20, 4, 38)
        p.path(steel, 8, 9, 11, 15, 14, 9)
        p.rect(mist, 13, 22, 16)
        p.rect(m3, 14, 20, 14, 22)
        p.rect(mist, 5, 42, 9)
        # Óculos de proteção
        p.rect(m3, 32, 10, 46, 17)
        p.rect(m5, 33, 11, 38, 15)
        p.rect(m5, 41, 11, 45, 15)
        p.path(navy, 32, 9, 38, 6, 46, 9)


def porta(x, y):
    with Peca(x, y) as p:
        b = CHAO-2-y
        p.rect(walnut, 0, 0, 55, b)
        p.rect(oak, 1, 1, 54, b)
        p.rect(maple, 1, 1, 54)
        p.rect(walnut, 5, 5, 50, b)
        p.rect(m1, 6, 6, 49, b)
        p.rect(m2, 7, 7, 47, b)
        p.rect(m3, 7, 7, 47)
        p.rect(m1, 12, 62, 43, b-8)
        p.rect('#1a50c8', 13, 63, 43, b-8)
        p.oval(ink, 15, 16, 40, 41, ink)
        p.oval('#8dd0ff', 17, 18, 38, 39, '#8dd0ff')
        p.path(white, 21, 30, 29, 21)
        p.path(white, 24, 32, 32, 23)
        p.rect(gold, 43, 54, 46, 56)
        p.rect(lemon, 43, 54, 45)


def lampada(x):
    with Peca(x, 0) as p:
        p.rect(navy, 14, 0, 15, 5)
        p.poly(m1, 8, 6, 21, 6, 29, 13, 0, 13)
        p.poly(m2, 9, 6, 18, 6, 24, 12, 2, 12)
        p.rect(lemon, 5, 14, 24, 15)
    s = Image.new('RGBA', (L, A))
    d = ImageDraw.Draw(s)
    d.polygon([(x+4, 17), (x+25, 17), (x+48, 84), (x-19, 84)], (255, 244, 170, 26))
    d.polygon([(x+7, 17), (x+22, 17), (x+34, 84), (x-5, 84)], (255, 244, 170, 26))
    cena.alpha_composite(s)


def piso():
    """Hexágonos que se repetem; de vez em quando, um vira anel de benzeno."""
    lado_x, lado_y = 32, 24   # passo entre colunas e entre linhas
    colunas, linhas = 6, 8
    im = Image.new('RGB', (lado_x*colunas, lado_y*linhas), '#c3cee6')
    d = ImageDraw.Draw(im)
    tons = ('#dde5f5', '#d6dff1', '#e3eaf8')
    for l in range(-1, linhas+1):
        for c in range(-1, colunas+1):
            x = c*lado_x + (16 if l % 2 else 0)
            y = l*lado_y
            n = ((c % colunas)*7 + (l % linhas)*5) % 11
            cor = tons[n % 3]
            d.polygon([(x+16, y+1), (x+30, y+9), (x+30, y+23), (x+16, y+31), (x+1, y+23), (x+1, y+9)], cor)
            d.line([(x+2, y+22), (x+2, y+9), (x+16, y+2), (x+29, y+9)], '#edf2fc')
            if n == 4:
                d.ellipse((x+9, y+9, x+22, y+22), outline='#b4c3e4')
    return im


def montar():
    parede()
    m = MEIO
    # Miolo: o que aparece também no celular.
    tabela_periodica(m+4, 13)
    lousa(m+172, 7)
    letreiro(m+136, 23)
    apostilas(m+182, 93)
    vidrarias(m+3, 93)
    erlenmeyer(m+8, 92, m1, m3, m5)
    tubos(m+34, 92)
    bequer(m+66, 92, jade, lime, mint)
    sombra(m+111, m+154, 141)   # o Rodrigo pisa aqui; ele mesmo entra por cima, em Sala.tsx
    maca(m+192, 92)
    # Esquerda
    janela(m-92, 8)
    bancada_da_janela(m-97, 96)
    microscopio(m-88, 95)
    planta(m-42, 95)
    armario(m-176, 32)
    # Direita
    relogio(m+346, 8)
    poster_atomo(m+408, 3)
    destilacao(m+315, 97)
    sombra(m+430+3, m+430+22, 134)
    planta(m+430, 134)
    caixa(m+457, 138)
    camisa(m+500, 22)
    porta(m+554, 20)
    jalecos(m+618, 22)
    sombra(m+511+3, m+511+22, 134)
    planta(m+511, 134)
    # Pontas: só em tela bem larga.
    molecula(m-218, 4)
    sombra(m-213+3, m-213+22, 134)
    planta(m-213, 134)
    janela(m-318, 8)
    bancada_da_janela(m-325, 96)
    erlenmeyer(m-315, 95, jade, lime, mint)
    bequer(m-285, 95, grape, iris, lilac)
    tubos(m-262, 95)


if __name__ == '__main__':
    montar()
    cena.save(DESTINO/'parede.png', optimize=True)
    piso().save(DESTINO/'piso.png', optimize=True)
    tira = Image.open(DESTINO/'rodrigo.png').convert('RGBA')
    tira.paste((0, 0, 0, 0), (0, 0, 72, 97))
    tira.paste(rodrigo(), (-8, 0))
    tira.save(DESTINO/'rodrigo.png', optimize=True)
