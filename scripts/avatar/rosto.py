"""As partes do rosto que o aluno escolhe. A primeira de cada lista é a que todo mundo tinha no começo."""
from base import *


def par(c, y, *faixas):
    """rows() dos dois lados: as colunas são do olho à esquerda de quem vê; o outro sai espelhado."""
    for i, f in enumerate(faixas):
        for x, r in zip(f[::2], f[1::2]):
            rect(c, x, y+i, r)
            rect(c, 63-r, y+i, 63-x)


def _peca(fn):
    def desenho():
        layer('parte', border=None)
        fn()
        finish()
    return desenho


# --- olhos: o da esquerda ocupa x 23 a 28, y 21 a 26 ---------------------------------------------

def _olho(x):
    rows(white, 22, (x, x+5), (x, x+5), (x, x+5), (x+1, x+4))
    rect(ink, x+1, 21, x+4, 23)
    rect(ink, x, 21, x+5)
    rect(o0, x+1, 24, x+4, 25)
    rect(o1, x+2, 24, x+3)
    rect(o2, x+2, 25, x+3)
    rect(mist, x, 22)
    rect(mist, x+5, 22)
    rect(white, x+2, 22)


def olhos_normal():
    for x in (23, 35):
        _olho(x)
    par(ink, 22, (22, 22))


def olhos_cilios():
    olhos_normal()
    # Pálpebra mais cheia e cílios virados para fora.
    par(ink, 20, (23, 27), (22, 28))
    par(ink, 19, (21, 21), (21, 22))
    par(ink, 22, (21, 22))
    par(russet, 26, (24, 26))


def olhos_gatinho():
    olhos_normal()
    par(ink, 20, (23, 26), (21, 28), (21, 22))
    par(ink, 19, (19, 20), (20, 21))


def olhos_brilhantes():
    for x in (23, 35):
        rows(white, 21, *[(x, x+5)]*5, (x+1, x+4))
        rect(ink, x+1, 20, x+4, 23)
        rect(ink, x, 20, x+5)
        rect(o0, x+1, 24, x+4, 26)
        rect(o1, x+1, 24, x+4, 25)
        rect(o2, x+2, 25, x+4)
        rect(white, x+1, 21, x+2, 22)
        rect(white, x+4, 24)
        rect(mist, x, 21)
        rect(mist, x+5, 21)
    par(ink, 20, (22, 22), (22, 22))
    par(ink, 19, (21, 21))


def olhos_serenos():
    for x in (23, 35):
        rect(tan, x, 20, x+5)
        rect(ink, x, 22, x+5)
        rows(white, 23, (x, x+5), (x+1, x+4))
        rect(ink, x+2, 22, x+4, 23)
        rect(o0, x+2, 24, x+4)
        rect(o2, x+3, 24)
        rect(white, x+2, 23)
        rect(terra, x+1, 21, x+4)
        rect(tan, x+1, 25, x+4)
    par(ink, 21, (22, 22))


def olhos_sorrindo():
    par(ink, 22, (24, 27), (23, 24, 27, 28), (22, 23, 28, 28))


OLHOS = {'normal': olhos_normal, 'cilios': olhos_cilios, 'gatinho': olhos_gatinho,
         'brilhantes': olhos_brilhantes, 'serenos': olhos_serenos, 'sorrindo': olhos_sorrindo}


# --- sobrancelhas --------------------------------------------------------------------------------

def sobrancelha_grossa():
    rows(brow, 17, (35, 39), (22, 27, 34, 40), (26, 29, 34, 35))
    rect(terra, 23, 19, 25)
    rect(tan, 36, 19, 39)
    rect(tan, 22, 19)
    rect(tan, 40, 18)


def sobrancelha_fina():
    par(brow, 17, (23, 27), (22, 22))


def sobrancelha_arqueada():
    par(brow, 16, (23, 25), (22, 22, 26, 27), (28, 28))


def sobrancelha_reta():
    par(brow, 17, (22, 28))
    par(terra, 18, (23, 28))


SOBRANCELHAS = {'grossa': sobrancelha_grossa, 'fina': sobrancelha_fina,
                'arqueada': sobrancelha_arqueada, 'reta': sobrancelha_reta}


# --- barba: na cor do cabelo ---------------------------------------------------------------------

def barba_cheia():
    rows(h1, 24, (19, 20, 43, 44), (19, 21, 42, 44), (19, 22, 41, 44), (20, 25, 38, 43), (20, 43), (21, 42), (21, 42),
         (22, 41), (23, 40), (25, 38), (27, 36))
    rows(h0, 28, (40, 43), (39, 42), (38, 42), (36, 41), (33, 40), (29, 38), (28, 36))
    rows(h2, 27, (21, 23), (22, 25), (23, 25), (24, 26))
    rect(h1, 26, 27, 37)
    rect(tan, 29, 28, 34, 30)


def barba_cavanhaque():
    rows(h1, 27, (28, 35), (26, 28, 35, 37), (26, 27, 36, 37), (26, 27, 36, 37), (26, 28, 35, 37), (27, 36), (28, 35), (29, 34))
    rows(h0, 31, (36, 37), (33, 36), (31, 35), (29, 34))
    rect(h2, 28, 27, 30)
    rect(h2, 28, 32, 30)


def barba_bigode():
    rows(h1, 27, (28, 35), (26, 30, 33, 37))
    rows(h0, 28, (34, 37), (25, 26, 37, 38))
    rect(h2, 28, 27, 30)


def barba_rala():
    # Só um tom abaixo da pele, com os fios mais fechados no queixo.
    rows(terra, 26, (20, 21, 42, 43), (20, 22, 41, 43), (21, 23, 28, 35, 40, 42), (22, 24, 39, 41), (23, 26, 37, 40),
         (25, 38), (27, 36), (29, 34))
    rect(terra, 28, 27, 35)
    rows(russet, 31, (35, 38), (31, 36), (29, 34))


BARBAS = {'rala': barba_rala, 'bigode': barba_bigode, 'cavanhaque': barba_cavanhaque, 'cheia': barba_cheia}


# --- boca: b0 é o contorno, b1 o lábio de baixo --------------------------------------------------

def boca_sorriso():
    rect(b0, 28, 29, 34)
    rect(b0, 33, 28, 35)
    rect(white, 30, 29, 33)
    rect(b1, 29, 30, 33)
    rect(b0, 34, 29)
    rect(tan, 27, 28)


def boca_discreta():
    rows(b0, 28, (28, 28, 35, 35), (29, 34))
    rect(b1, 30, 30, 33)


def boca_cheia():
    rows(b0, 28, (30, 31, 33, 34), (28, 35))
    rows(b1, 30, (29, 34), (30, 33))
    rect(b2, 30, 30, 31)


def boca_aberta():
    rows(b0, 28, (27, 36), (28, 35), (28, 35), (29, 34), (30, 33))
    rect(white, 29, 29, 34)
    rect('#d8455a', 30, 30, 33)
    rect('#ff8f8f', 31, 31, 32)


def boca_seria():
    rect(b0, 29, 29, 34)
    rect(b1, 30, 30, 33)


BOCAS = {'sorriso': boca_sorriso, 'discreta': boca_discreta, 'cheia': boca_cheia,
         'aberta': boca_aberta, 'seria': boca_seria}


# --- marcas e brincos ----------------------------------------------------------------------------

def marca_sardas():
    par(russet, 26, (22, 22, 25, 25), (21, 21, 24, 24, 27, 27), (23, 23))
    rect(russet, 31, 24)
    rect(russet, 33, 25)


def marca_pinta():
    rect(brow, 37, 30)


def marca_corada():
    par(blush, 25, (21, 22), (20, 24), (20, 24), (21, 23))
    par(sun, 26, (21, 21))


def marca_curativo():
    rows('#f2c79a', 24, (28, 35), (28, 35), (28, 35))
    rect('#fff0d8', 28, 24, 35)
    rect('#d99a6a', 28, 26, 35)
    rect('#d99a6a', 31, 25, 32)


MARCAS = {'corada': marca_corada, 'sardas': marca_sardas, 'pinta': marca_pinta, 'curativo': marca_curativo}


def brinco_ponto():
    par(gold, 26, (16, 17), (16, 17))
    rect(white, 16, 26)
    rect(white, 46, 26)


def brinco_argola():
    # O miolo é vazado: aparece o que está atrás.
    par(ink, 26, (15, 18), (14, 14, 19, 19), (14, 14, 19, 19), (14, 14, 19, 19), (14, 15, 18, 19), (15, 18))
    par(gold, 26, (16, 17), (15, 15, 18, 18), (15, 15, 18, 18), (15, 15, 18, 18), (16, 17))
    par(lemon, 27, (15, 15))


def brinco_pedra():
    par(ink, 26, (16, 17), (15, 18), (15, 18), (15, 18), (16, 17))
    par(gold, 26, (16, 17))
    par('#1cc9bc', 27, (16, 17), (16, 17), (16, 17))
    rect('#acfffa', 16, 27)
    rect('#acfffa', 46, 27)


BRINCOS = {'ponto': brinco_ponto, 'argola': brinco_argola, 'pedra': brinco_pedra}

PARTES = {campo: {nome: _peca(fn) for nome, fn in opcoes.items()} for campo, opcoes in
          (('olhos', OLHOS), ('sobrancelha', SOBRANCELHAS), ('barba', BARBAS), ('boca', BOCAS),
           ('marca', MARCAS), ('brinco', BRINCOS))}
