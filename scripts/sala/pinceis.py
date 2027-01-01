"""Pincéis da sala: cada peça é desenhada solta, ganha contorno de 1 px e cai na cena."""
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'avatar'))

L, A = 1024, 160   # a parede inteira; no celular aparece só o miolo
CHAO = 122         # primeira linha do piso

ink, dark = '#211933', '#34213a'
walnut, wood, oak, maple, butter = '#653145', '#994137', '#ca622e', '#f3963a', '#ffcb69'
navy, steel, mist, ice, white = '#39345a', '#706d99', '#a8b3d5', '#d8e7f3', '#fffdf5'
orange, gold, lemon = '#e97029', '#ffb923', '#fff48e'
teal, jade, lime, mint = '#095368', '#009a70', '#61e836', '#d3ff72'
grape, iris, lilac = '#7637b8', '#a565ef', '#ca91ff'
red, rose = '#c02f4c', '#ff7a7a'
# Azuis da marca, do fundo ao brilho.
m0, m1, m2, m3, m4, m5 = '#0a1a4a', '#12338a', '#1e5be0', '#1e8bff', '#3fc0ff', '#b8f0ff'

cena = Image.new('RGBA', (L, A))


class Peca:
    """with Peca() as p: p.rect(...). `borda=None` para detalhe sem contorno."""
    def __init__(self, x=0, y=0, borda=ink):
        self.x, self.y, self.borda = x, y, borda

    def __enter__(self):
        self.im = Image.new('RGBA', (L, A))
        self.d = ImageDraw.Draw(self.im)
        self.d.fontmode = '1'
        return self

    def __exit__(self, erro, *_):
        if erro:
            return
        if self.borda:
            a = self.im.getchannel('A').point(lambda v: 255 if v else 0)
            cruz = ImageChops.lighter(
                a.filter(ImageFilter.Kernel((3, 3), (0, 0, 0, 1, 1, 1, 0, 0, 0), 1)),
                a.filter(ImageFilter.Kernel((3, 3), (0, 1, 0, 0, 1, 0, 0, 1, 0), 1)))
            self.im.paste(self.borda, mask=ImageChops.subtract(cruz, a))
        cena.alpha_composite(self.im)

    def rect(self, c, x, y, r=None, b=None):
        r = x if r is None else r
        b = y if b is None else b
        self.d.rectangle((self.x+x, self.y+y, self.x+r, self.y+b), c)

    def rows(self, c, y, *faixas):
        for i, f in enumerate(faixas):
            for x, r in zip(f[::2], f[1::2]):
                self.rect(c, x, y+i, r)

    def _pts(self, xy):
        return [(self.x+x, self.y+y) for x, y in zip(xy[::2], xy[1::2])]

    def path(self, c, *xy):
        self.d.line(self._pts(xy), fill=c)

    def poly(self, c, *xy):
        self.d.polygon(self._pts(xy), fill=c)

    def oval(self, c, x, y, r, b, fundo=None):
        self.d.ellipse((self.x+x, self.y+y, self.x+r, self.y+b), outline=c, fill=fundo)

    def bola(self, x, y, t, sombra, cor, luz):
        """Átomo: esfera de diâmetro t com a luz no alto à esquerda."""
        self.oval(sombra, x, y, x+t-1, y+t-1, sombra)
        self.oval(cor, x, y, x+t-2, y+t-2, cor)
        self.rect(luz, x+t//4, y+t//4, x+t//4+max(0, t//4-1), y+t//4)

    def texto(self, c, x, y, s):
        for ch in s:
            g = LETRAS[ch]
            for j, linha in enumerate(g):
                for i, v in enumerate(linha):
                    if v == '#':
                        self.rect(c, x+i, y+j-(len(g)-5))
            if ch == 'Ç':  # cedilha, embaixo da linha
                self.rect(c, x+2, y+5)
                self.rect(c, x+1, y+6)
            x += len(g[0])+1
        return x


def _letras(txt):
    saida = {}
    for bloco in txt.strip().split('\n\n'):
        nomes, *linhas = bloco.split('\n')
        nomes = nomes.split()
        for i, n in enumerate(nomes):
            g = [l.split()[i] for l in linhas]
            saida[n] = g
    saida[' '] = ['..']*5
    return saida


# 4x5, maiúsculas. O acento sobe duas linhas.
LETRAS = _letras('''
A C D E F H I
.##. .### ###. #### #### #..# #
#..# #... #..# #... #... #..# #
#### #... #..# ###. ###. #### #
#..# #... #..# #... #... #..# #
#..# .### ###. #### #... #..# #

K L M N O P Q
#..# #... #...# #..# .##. ###. .##.
#.#. #... ##.## ##.# #..# #..# #..#
##.. #... #.#.# #.## #..# ###. #..#
#.#. #... #...# #..# #..# #... #.#.
#..# #### #...# #..# .##. #... .#.#

R S T U V B ,
###. .### ### #..# #.# ###. ..
#..# #... .#. #..# #.# #..# ..
###. .##. .#. #..# #.# ###. ..
#.#. ...# .#. #..# #.# #..# .#
#..# ###. .#. .##. .#. ###. #.

Ã ! 2 7 + = Á
.#.# # ##. ### ... ... ..#.
#.#. # ..# ..# .#. ### .#..
.##. # .#. .#. ### ... .##.
#..# . #.. .#. .#. ### #..#
#### # ### .#. ... ... ####
#..# . ... ... ... ... #..#
#..# . ... ... ... ... #..#
''')
# Estas não têm acento: fica só a altura normal.
for _n in '!27+=':
    LETRAS[_n] = LETRAS[_n][:5]
LETRAS['Ç'] = LETRAS['C']
LETRAS['É'] = ['..#.', '.#..'] + LETRAS['E']
