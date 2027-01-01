from base import *


def redondos(edicao):
    aro, luz, ponte = {
        PADRAO: (ink, steel, navy),
        VETERANO: (deep, lemon, gold),
        CHAMA: ('#8b243a', lemon, orange),
    }[edicao]
    layer('oculos',border=None)
    path(aro,17,21,20,22,21,23)
    path(aro,42,23,44,21,46,21)
    rect(aro,30,22,33)
    rect(ponte,31,22,32)
    for x in (21,33):
        rows(aro,19,(x+3,x+6),(x+2,x+2,x+7,x+7),(x+1,x+1,x+8,x+8))
        rect(aro,x,22,x,24)
        rect(aro,x+9,22,x+9,24)
        rows(aro,25,(x+1,x+1,x+8,x+8),(x+2,x+2,x+7,x+7),(x+3,x+6))
        rect(luz,x+2,20)
        rect(white,x+1,21)
        rect(ponte,x+3,27,x+6)
        if edicao == VETERANO:
            rect(gold,x+3,19,x+6)
            rect(lemon,x+3,19)
            rect(gold,x+1,25)
        elif edicao == CHAMA:
            rect(orange,x+3,27,x+5)
            rect(gold,x+2,26)
            rect(orange,x+7,20,x+8)
    if edicao == CHAMA:
        path(orange,18,19,19,21,21,22)
        path(orange,45,19,44,21,42,22)
        rect(gold,19,21)
        rect(gold,44,21)
    finish()


def protecao(edicao):
    aro, borda, reflexo = {
        PADRAO: ('#27405c','#529abd','#9ceafa'),
        VETERANO: ('#182147','#4766a1','#a6cfff'),
        CHAMA: ('#75223c','#e86031','#ffbe66'),
    }[edicao]
    layer('viseira',border=None)
    # Lente contínua com recorte no nariz.
    rect(aro,20,19,43)
    rect(borda,21,20,42)
    rect(reflexo,22,20,27)
    rect(white,23,20,24)
    rect(reflexo,33,20,36)
    path(aro,29,26,30,25,30,24,33,24,33,25,34,26)
    rect(reflexo,31,23,32)
    for lado in (1,-1):
        def x(i):
            return i if lado == 1 else 63-i
        # Aba lateral e dobradiça.
        poly(aro,x(16),21,x(20),19,x(21),25,x(18),24,x(17),22)
        path(borda,x(17),21,x(19),21,x(20),24)
        path(reflexo,x(18),21,x(19),22)
        path(aro,x(20),20,x(20),24,x(23),27,x(28),27,x(29),26)
        path(borda,x(21),24,x(23),26,x(28),26,x(29),25)
        path(reflexo,x(22),25,x(23),26,x(25),26)
        path(white if lado == 1 else reflexo,x(21),23,x(22),21)
        if edicao == VETERANO:
            path(gold,x(17),21,x(19),21,x(20),19,x(24),19)
            rect(lemon,x(20),19)
            path(gold,x(26),27,x(28),27,x(29),26)
            rect(lemon,x(28),27)
        elif edicao == CHAMA:
            poly(orange,x(17),19,x(19),21,x(19),19,x(20),21,x(20),23,x(18),22)
            path(lemon,x(18),21,x(19),22)
            path(gold,x(26),26,x(28),26,x(29),25)
            rect(lemon,x(22),25)
    if edicao == VETERANO:
        rect(aro,29,20,34)
        rect(gold,30,19,33)
        rect(lemon,31,20,32)
    elif edicao == CHAMA:
        rect(orange,30,24,33)
        rect(gold,31,23,32)
    else:
        rect(ice,30,20,31)
    finish()


def escuros(edicao):
    aro, vidro, luz, brilho = {
        PADRAO: ('#151427','#292647','#484776','#979dce'),
        VETERANO: ('#131631','#1b2c58','#33569a','#81baff'),
        CHAMA: ('#371633','#80213e','#dd402d','#ffb22a'),
    }[edicao]
    layer('solar',border=None)
    path(aro,16,21,20,20,25,20,30,21,33,21,38,20,43,20,47,21)
    rect(aro,17,21,46)
    rect(aro,30,22,33)
    for x in (20,33):
        rows(aro,21,(x,x+10),(x,x+10),(x+1,x+10),(x+1,x+9),
             (x+2,x+8),(x+3,x+7))
        rows(vidro,21,(x+1,x+9),(x+1,x+9),(x+2,x+9),(x+2,x+8),(x+3,x+7))
        if edicao == CHAMA:
            # Reflexo de fogo no espelhado.
            poly(luz,x+1,21,x+9,21,x+7,23,x+4,24,x+2,23)
            poly(orange,x+2,24,x+5,22,x+4,24,x+8,21,x+7,25,x+4,25)
            path(brilho,x+4,25,x+7,23,x+6,25)
            rect(lemon,x+5,25,x+6)
            path(brilho,x+1,21,x+4,21)
            rect(white,x+2,21)
        else:
            poly(luz,x+1,21,x+6,21,x+3,24,x+2,23)
            path(brilho,x+2,23,x+4,21)
            path(luz,x+5,24,x+8,21)
            rect(ice,x+3,21)
        if edicao == VETERANO:
            rect(gold,x,20,x+10)
            rect(lemon,x+2,20,x+3)
            path(gold,x+2,25,x+3,26,x+7,26,x+8,25)
            rect(lemon,x+3,26)
    if edicao == VETERANO:
        rect(gold,31,22,32)
        rect(gold,18,21,19)
        rect(gold,44,21,45)
    elif edicao == CHAMA:
        path(orange,17,20,19,21,21,21)
        path(orange,46,20,44,21,42,21)
    else:
        rect(mist,19,21)
        rect(mist,44,21)
    finish()


ROSTOS = {
    'oculos-de-protecao': protecao,
    'oculos-redondos': redondos,
    'oculos-escuros': escuros,
}
