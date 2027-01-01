from base import *

TECIDO = {
    PADRAO: (navy,steel,mist,ice,white),
    VETERANO: ('#151532','#202953','#30417a','#415899','#617fc6'),
    CHAMA: ('#7e293e','#cb5135','#ef8440','#ffac56','#ffcb76'),
}

def jaleco(edicao,sentado):
    dy = 4 if sentado else 0
    camiseta(PADRAO,sentado)
    navy,steel,mist,ice,white = TECIDO[edicao]
    layer('luz',dy,None)
    poly(t3,28,41,35,41,36,48,34,51,36,50,37,55,32,56,27,55)
    path(t2,36,52,33,53)
    path(t1,26,54,30,55,27,55)
    finish()
    layer('coat',dy)
    poly(steel,26,35,18,38,15,42,18,52,14,67,22,68,24,66,26,53,27,39)
    poly(white,26,36,18,39,17,43,19,53,15,66,21,67,24,65,26,49)
    poly(ice,18,42,20,46,24,50,20,50,24,51,19,54)
    poly(ice,18,57,20,64,23,66,16,65)
    path(mist,18,57,23,56,22,61,20,62,17,61)
    path(steel,18,57,23,56)
    rect(steel,24,53)
    rect(steel,23,63)
    poly(steel,37,35,46,38,48,43,45,52,49,66,43,68,39,68,37,55)
    poly(ice,38,36,46,39,45,53,48,65,42,67,40,67,38,52)
    poly(white,38,36,46,39,45,44,40,53,44,51,42,58,44,65,40,66,38,55)
    poly(mist,45,51,47,61,44,59,40,55,43,54,42,53)
    path(steel,40,57,45,58,46,62,42,62,41,61)
    finish()

    layer('lapels',dy,None)
    poly(mist,25,34,21,37,21,41,23,42,21,44,25,53,27,45,27,34)
    poly(white,26,34,22,37,22,40,25,42,23,44,25,50,26,43)
    path(steel,21,41,24,42,22,44,25,51)
    path(navy,27,36,26,48,25,53)
    poly(mist,37,34,41,37,43,41,41,42,43,45,38,53,37,45)
    poly(white,37,34,41,38,42,40,39,42,41,44,38,50)
    path(steel,43,41,40,42,42,44,38,51)
    path(navy,36,36,37,48,38,54)
    # Gola dobrada e caneta no bolso.
    path(mist,24,37,23,40,25,42)
    path(mist,39,37,40,40,39,41)
    path(ice,27,35,26,42)
    path(ice,36,35,37,42)
    rect(white,41,46,45,50)
    rect(ice,41,48,45,50)
    path(mist,41,48,41,50,43,51,45,50)
    rect(steel,41,47,45)
    rect(navy,43,44,44,47)
    rect('#a32a32' if edicao == CHAMA else iris,43,44,43,47)
    rect(lemon,43,44)
    rect(gold,43,45)
    rect(steel,24,53,24,54)
    rect(ice,24,53)
    finish()

def shoulders(dy,edicao):
    navy,steel,mist,ice,white = TECIDO[edicao]
    layer('shoulders',dy,None)
    rows(ink,34,(25,26,37,38),(23,24,39,40),(21,22,41,42),
         (18,20,43,45),(15,17,46,48),(14,14,49,49),(13,13,50,50))
    rows(white,36,(23,24,39,40),(21,22,41,42),(18,20,43,45),
         (15,19,44,48),(14,19,45,49),(14,19,45,49),(14,18,45,49))
    rect(ice,20,38,20,40)
    rect(ice,42,38,42,40)
    path(mist,45,41,46,42,46,44)
    rect(ice,48,40,49,41)
    rect(ice,49,42)
    rect(white,43,39,44,41)
    rect(ice,43,41)
    rect(mist,42,40)
    rect(white,43,42,44)
    path(mist,22,41,24,42)
    path(ice,23,44,24,46)
    rect(white,44,43)
    rect(ice,45,43)
    path(ice,18,41,19,42)
    finish()

def standing_arms(edicao):
    navy,steel,mist,ice,white = TECIDO[edicao]
    layer('sleeves')
    rows(ice,39,(15,18,45,47),(14,18,45,48),(14,18,45,49),(13,18,46,49),
         (13,18,46,50),(13,18,46,50),(12,18,46,51),(12,18,46,51),
         (12,18,46,51),(12,17,46,52),(11,17,45,52),(11,17,45,52),
         (11,17,44,51),(12,17,43,50),(12,17,43,49))
    poly(white,17,39,15,39,14,42,12,48,13,50,16,47,14,47,17,44)
    poly(mist,18,44,17,48,15,49,17,49,17,52,12,51)
    poly(white,46,39,48,40,50,46,47,44)
    poly(mist,46,43,47,47,51,49,49,50,45,49)
    path(steel,11,50,17,51)
    path(steel,45,48,50,53)
    path(white,11,51,17,52,12,52)
    poly(white,45,49,48,51,49,53,48,54,44,51)
    finish()
    shoulders(0,edicao)
    layer('seams',0,None)
    rect(ice,18,42)
    path(steel,18,43,18,46,17,48)
    path(mist,18,49,18,51)
    rect(white,12,52,15,53)
    rect(ice,16,52,17)
    rect(ice,15,53,17)
    path(steel,11,51,11,53,12,53)
    path(steel,18,56,22,56)
    path(mist,18,62,21,62,22,61,22,57)
    rect(ice,18,57,21,57)
    rect(white,18,58,21,60)
    rect(mist,18,61,20)
    rect(ice,17,64,21,65)
    rect(white,23,63)
    rect(white,23,62)
    rect(mist,22,62)
    rect(ice,20,54,21)
    rect(ice,18,55,21)
    rect(mist,45,42)
    path(navy,39,54,41,56,44,58,46,58)
    rows(ice,56,(46,46),(44,46),(43,46),(42,47),(43,47),(44,47))
    path(steel,40,55,42,57,46,58)
    path(navy,43,57,45,57,46,58)
    path(white,39,55,41,57,45,59)
    rect(ice,45,60,46,62)
    path(white,39,56,41,58,44,59)
    path(white,40,58,42,60,44,60)
    rect(mist,40,59,40,61)
    rect(ice,41,60,44,61)
    path(steel,40,62,44,63,45,62)
    rect(white,42,60,45,61)
    rect(white,42,62,44)
    path(mist,46,59,46,62)
    rect(ice,44,64,47,65)
    rect(ice,45,56)
    rect(mist,45,57)
    rect(white,41,56)
    rect(white,42,57)
    rect(white,43,58,45)
    path(steel,39,55,41,57,44,58,46,58)
    rect(ice,40,56)
    rect(white,40,57)
    rect(white,41,58)
    rect(mist,46,56,46,57)
    rect(ice,47,54)
    rect(ice,48,53)
    path(steel,45,49,49,52)
    path(white,45,50,48,52)
    rect(ice,49,51,50)
    rect(white,44,51)
    rect(mist,42,50,43)
    rect(white,19,48,20,49)
    rect(ice,20,50,22)
    rect(ice,19,51)
    path(white,12,51,15,51)
    rect(ice,16,51)
    path(steel,11,50,15,50,17,51)
    finish()

def writing(dy,edicao):
    navy,steel,mist,ice,white = TECIDO[edicao]
    layer('sleeves',dy+2)
    rows(ice,39,(15,18,45,48),(14,18,45,49),(13,18,45,49),(12,18,45,50),
         (12,18,45,50),(11,18,45,51),(11,17,46,51),(10,17,46,52),
         (10,17,45,52),(9,17,45,53),(9,17,44,53),(9,17,44,53),
         (9,17,43,53),(10,17,43,52),(11,17,44,51))
    poly(white,16,39,18,39,17,43,12,48,10,48,13,42)
    poly(mist,17,44,17,48,12,48)
    poly(mist,10,52,16,50,16,53,11,53)
    path(steel,10,49,13,48,16,48,17,49)
    poly(white,45,39,48,39,50,45,49,45,47,42,46,46)
    poly(mist,46,44,48,47,51,48,47,49,46,51)
    path(steel,45,48,49,48,51,49)
    path(mist,52,51,49,53,44,53)
    path(white,44,49,48,49,49,50)
    finish()
    shoulders(dy,edicao)
    layer('elbows',dy,None)
    rows(ink,41,(12,12,51,51),(12,12,51,51),(11,11,52,52),(11,11,52,52))
    rows(white,41,(13,16,47,50),(13,16,47,50),(12,16,47,51),(12,14,48,51))
    poly(ice,47,43,50,44,51,48,47,48)
    rect(ice,18,43,19,45)
    rect(white,17,44,18)
    rect(ice,17,45)
    rect(ice,45,43,45,45)
    path(steel,18,45,18,48,17,50)
    path(steel,46,45,46,48,47,49)
    rect(mist,47,47,48)
    rect(ice,12,46,14)
    path(mist,11,48,13,47,15,47)
    path(steel,10,53,12,54,15,54)
    finish()


def camiseta(edicao,sentado):
    dy = 4 if sentado else 0
    d,s,b,l = MALHAS[edicao]
    layer('tee',dy)
    poly(s,26,35,37,35,46,39,44,47,43,54,44,59,37,61,23,60,19,59,
         20,53,19,46,17,39)
    poly(b,26,35,37,35,45,39,41,45,41,51,37,54,41,53,42,57,36,59,
         21,58,22,55,21,45,18,39)
    poly(l,25,36,27,36,28,40,33,42,26,41,23,45,23,42,20,40,20,38)
    path(l,22,49,23,52,26,54)
    path(s,20,53,24,55,29,56)
    path(l,22,57,30,58)
    path(s,41,49,38,51,35,52)
    path(d,43,56,39,58,36,58)
    path(s,25,36,27,39,30,41,34,41,37,39,38,36)
    rows(d,36,(27,36),(27,36),(28,35),(29,34))
    path(l,27,40,29,41,32,41)
    if edicao == VETERANO:
        # Faixa de capitão e estrela bordada.
        poly(s,22,51,39,37,42,38,22,55)
        path(l,22,50,38,37)
        path(gold,21,56,42,38)
        path(lemon,35,44,39,41)
        estrela(37,47)
        path(gold,25,36,27,39,30,40,34,40,37,38,38,36)
        path(gold,20,58,31,59,37,59,42,58)
    elif edicao == CHAMA:
        path(lemon,25,36,27,39,30,40,34,40,37,38)
        poly(s,21,58,27,55,29,50,29,53,33,50,37,43,36,50,40,47,40,53,43,51,41,58,36,60)
        poly(gold,23,58,30,54,35,48,33,54,37,52,39,50,38,55,35,58)
        path(lemon,29,58,33,57,36,55)
        path(lemon,32,47,33,45)
        path(gold,36,48,39,44)
        path(d,20,59,26,59,31,58,34,58,38,56,37,59,42,57)
    finish()


def estrela(x,y):
    rows(gold,y-2,(x,x),(x-1,x+1),(x-2,x+2),(x-1,x+1),(x,x))
    rect(lemon,x,y-1,x,y+1)
    rect(white,x-1,y,x)


MALHAS = {
    PADRAO: (t0,t1,t2,t3),
    VETERANO: ('#161633','#202953','#344881','#5979bd'),
    CHAMA: ('#82203b','#cb3130','#fc692a','#ffb746'),
}

def mangas_camiseta(edicao,sentado):
    dy = 4 if sentado else 0
    d,s,b,l = MALHAS[edicao]
    layer('bracos')
    if sentado:
        poly(tan,12,49,17,51,16,55,19,58,13,60,10,59,9,57)
        poly(peach,12,51,15,52,13,56,10,57)
        path(terra,10,58,12,59,15,58)
        poly(terra,46,50,51,50,53,54,53,58,50,60,46,59,44,56)
        poly(tan,46,51,50,51,52,56,50,58,46,58,45,55)
        path(peach,47,53,48,56,50,55)
    else:
        poly(tan,12,46,17,46,17,50,16,55,12,56,11,53)
        poly(peach,12,47,15,47,14,51,12,54)
        path(terra,16,48,16,51,15,53)
        poly(terra,46,46,51,45,52,50,51,53,46,56,43,53)
        poly(tan,46,46,50,46,51,50,47,54,44,52)
        path(peach,47,48,47,50,45,52)
        path(terra,48,52,50,51)
    finish()
    layer('mangas',dy)
    poly(s,19,38,15,39,13,42,11,47,18,49,20,44)
    poly(b,19,38,15,39,13,42,12,46,17,47,19,43)
    poly(l,19,38,15,39,13,42,12,45,14,44,17,40)
    path(d,11,47,17,49,18,49)
    path(l,12,46,15,47)
    poly(s,44,38,48,39,50,42,52,46,46,49,44,44)
    poly(b,44,38,48,39,50,42,50,44,46,46)
    path(d,46,49,52,46)
    path(b,47,47,51,45)
    finish()
    layer('costuras',dy,None)
    path(b,18,39,20,39,21,41)
    rows(ink,36,(21,22),(18,20))
    path(l,16,39,19,38,22,38)
    path(b,42,38,45,39,46,41)
    path(b,20,40,21,45)
    rect(b,43,39,43,42)
    path(s,19,41,20,45,19,47)
    path(s,44,41,43,44,44,47)
    if edicao == VETERANO:
        for y in (44,46):
            path(gold,13,y,18,y+2)
            path(gold,46,y+2,50,y)
            rect(lemon,13,y,14)
    elif edicao == CHAMA:
        rows(gold,42,(15,15,48,48),(15,16,48,48),(14,16,47,49),
             (13,17,46,50),(13,16,46,48))
        path(lemon,14,46,15,44,16,46)
        path(lemon,47,46,48,44,49,45)
    finish()


def mangas_jaleco(edicao,sentado):
    if sentado:
        writing(4,edicao)
    else:
        standing_arms(edicao)
    if edicao == PADRAO:
        return
    dy = 4 if sentado else 0
    layer('acabamento',dy,None)
    if edicao == VETERANO:
        path(gold,15,39,20,37,23,37)
        path(gold,41,37,44,38,48,39)
        path(lemon,16,39,19,38)
        path(gold,21,41,24,42,22,44,25,51)
        path(gold,43,41,40,42,42,44,38,51)
        rect(lemon,43,44,43,46)
        if not sentado:
            path(gold,15,66,21,67,24,65)
            path(gold,39,67,42,67,48,65)
    else:
        # Lapelas de cetim e um único bordado na manga.
        path(lemon,25,36,22,38,22,40,24,41)
        path(lemon,38,36,41,39,41,40,39,41)
        rows('#ce3c2c',41,(16,16),(15,16),(14,16,18,18),(14,18),(14,18),(15,17))
        path(lemon,15,45,16,43,16,45,17,44)
        path('#ffcb76',22,46,24,50)
        path('#ffac56',42,46,40,50)
        if not sentado:
            path(orange,15,65,21,66,23,65)
            path(orange,40,66,43,66,48,64)
    finish()


# Sombra profunda, dobra, meio-tom, luz e recorte.
MOLETOM = {
    PADRAO: ('#153051','#13546a','#148183','#23af99','#6de7ba'),
    VETERANO: ('#141431','#22254c','#31427b','#4864a4','#779bdf'),
    CHAMA: ('#511633','#892039','#c93036','#f34e2d','#ff963d'),
}

JAQUETA = {
    PADRAO: ('#501c40','#852147','#c63752','#ef5360','#ff977d'),
    VETERANO: ('#10132c','#1c2451','#30437e','#4166ac','#7ba2e9'),
    CHAMA: ('#651839','#ad2630','#ed4824','#ff7626','#ffb441'),
}

MANGAS = {
    PADRAO: (navy,steel,mist,ice,white),
    VETERANO: ('#413154','#a07262','#e0a956','#ffdc97','#fff6d7'),
    CHAMA: ('#150f28','#261832','#402241','#62304a','#a64247'),
}


def moletom(edicao,sentado):
    dy = 4 if sentado else 0
    d,s,m,b,l = MOLETOM[edicao]
    layer('blusao',dy)
    poly(s,24,35,39,35,48,39,44,49,46,59,44,63,42,65,
         21,65,18,63,17,59,19,48,15,39)
    poly(m,23,36,41,36,46,39,42,47,42,51,38,54,42,53,44,59,
         40,62,21,62,18,60,20,55,19,47,16,39)
    poly(b,20,37,32,40,40,39,42,44,40,50,36,52,39,52,32,57,
         23,55,21,51,22,48,19,42,16,40)
    poly(l,18,38,21,38,26,41,23,42,21,46)
    path(m,20,47,23,51,26,52)
    path(l,21,49,22,51,24,52)
    path(s,44,46,41,51,38,53)
    path(s,18,58,22,60,27,61,23,61)
    path(b,19,57,23,59)
    path(d,43,59,39,62,32,62)
    path(m,20,63,27,64,36,64)
    path(b,20,63,25,63)
    # Bolso canguru, com as duas entradas em viés.
    poly(s,26,54,36,54,40,59,39,61,23,61,22,59)
    poly(m,26,53,36,53,39,59,36,60,23,60,23,58)
    poly(b,27,53,36,53,38,57,31,59,24,59)
    path(m,25,53,26,52,36,52)
    path(l,23,58,26,53,34,53)
    path(d,22,59,22,57,25,54)
    path(s,23,56,25,53)
    path(d,37,54,39,57,39,59)
    path(s,24,61,36,61,39,60)
    path(m,24,60,31,60)
    if edicao == VETERANO:
        path(gold,20,64,26,65,39,65,43,64)
        path(lemon,21,64,23,64)
        path(gold,23,57,26,53,29,53)
        path(gold,37,54,39,57)
        estrela(31,57)
    elif edicao == CHAMA:
        poly('#ff8823',24,60,29,57,32,54,31,58,35,56,34,59,37,58,36,60)
        path(gold,28,60,30,58,30,60,33,59)
        path(lemon,30,60,32,59)
    else:
        rect(d,34,59,37,60)
        rect(gold,35,59,36)
    finish()

    layer('capuz',dy)
    poly(s,16,36,18,32,22,30,41,30,45,32,47,36,44,39,38,41,
         32,44,29,44,21,41,18,39)
    poly(m,17,36,19,32,23,31,40,31,44,32,46,36,41,38,35,41,30,43,22,40)
    poly(d,20,34,24,32,40,32,43,34,39,38,33,41,30,41,25,38)
    for lado in (1,-1):
        def x(i):
            return i if lado == 1 else 63-i
        forro = {PADRAO:l,VETERANO:gold,CHAMA:orange}[edicao]
        poly(forro,x(17),35,x(19),32,x(23),31,x(26),32,x(21),33,x(19),36)
        poly(b,x(17),35,x(23),36,x(31),41,x(29),42,x(22),39)
        path(l if lado == 1 else m,x(18),35,x(23),36,x(28),39)
        if edicao == VETERANO:
            path(lemon,x(20),33,x(23),31)
            path(gold,x(22),39,x(28),41)
        elif edicao == CHAMA:
            path(gold,x(18),34,x(21),32,x(24),32)
    poly(b,29,42,35,39,40,37,38,40,31,43)
    path(l,29,42,35,39,40,37)
    path(m,23,38,27,41,29,41)
    if edicao == PADRAO:
        path(b,18,35,19,33,22,32)
    path(s,45,35,42,36,40,38)
    finish()
    layer('cordoes',dy,None)
    for x,y,fim in ((26,50,27),(37,48,36)):
        rect(d,x-1,40,x+1,41)
        cordao = {PADRAO:ice,VETERANO:gold,CHAMA:lemon}[edicao]
        path(s,x+1,42,x+1,44,fim+1,46,fim+1,y)
        path(cordao,x,41,x,44,fim,46,fim,y)
        rect(white if edicao == PADRAO else lemon,x,41,x,42)
        rect(d,fim,y-1,fim+1,y+1)
        rect(gold if edicao == PADRAO else lemon,fim,y-1,fim,y)
    if edicao == VETERANO:
        path(s,28,46,31,48,35,46)
        path(m,29,46,31,47,34,46)
    finish()


def jaqueta(edicao,sentado):
    dy = 4 if sentado else 0
    camiseta(PADRAO,sentado)
    d,s,m,b,l = JAQUETA[edicao]
    faixa = {PADRAO:white,VETERANO:gold,CHAMA:lemon}[edicao]
    layer('malha',dy,None)
    poly(t1,27,41,29,43,27,54)
    poly(t1,35,42,36,42,36,57,30,56,35,55,34,53,35,50)
    poly(t3,29,42,33,42,33,45,30,48,32,47,29,49)
    path(t3,28,56,31,57)
    path(t1,27,52,30,54)
    finish()
    layer('colete',dy)
    for lado in (1,-1):
        def x(i):
            return i if lado == 1 else 63-i
        poly(d,x(27),34,x(24),34,x(22),36,x(15),39,x(18),48,x(17),58,
             x(19),62,x(24),62,x(25),59,x(26),51,x(26),43)
        poly(s,x(25),36,x(16),39,x(19),48,x(18),57,x(21),59,x(25),59,x(25),42)
        poly(m,x(23),36,x(16),39,x(19),45,x(20),53,x(18),56,x(22),58,x(24),57,x(25),40)
        poly(b if lado == 1 else m,x(23),36,x(16),39,x(20),43,x(21),49,x(24),47,x(25),41)
        path(l if lado == 1 else b,x(17),39,x(22),37,x(24),40)
        path(b,x(20),57,x(24),58)
        # Gola e barra caneladas.
        poly(d,x(25),34,x(27),34,x(27),41,x(26),43,x(22),36)
        path(faixa,x(24),35,x(24),36,x(26),40)
        path(faixa,x(19),60,x(21),61,x(24),61)
        path(s,x(25),42,x(25),51,x(24),58)
        path(d,x(19),55,x(23),51)
        path(l,x(19),56,x(23),52)
        path(b,x(19),57,x(23),53)
        path(s,x(21),49,x(23),50)
    finish()
    layer('botoes',dy,None)
    for y in (43,48,53,58):
        rect(faixa,25 if y < 54 else 24,y)
    path(b,38,42,38,51,39,56)
    if edicao == VETERANO:
        estrela(40,45)
        path(gold,22,37,24,41)
        path(gold,41,37,39,41)
        path(gold,19,55,22,52)
    elif edicao == CHAMA:
        rows(d,42,(41,41),(40,41),(39,41),(39,42),(39,42),(40,41))
        path(lemon,40,46,41,44,41,46)
    else:
        rows(white,43,(39,42),(39,42),(39,42),(40,41))
        rect(m,40,44,41)
        rect(ice,40,47,41)
    finish()



def mangas_largas(edicao,sentado,colegial):
    dy = 4 if sentado else 0
    d,s,m,b,l = (MANGAS if colegial else MOLETOM)[edicao]
    punho = JAQUETA[edicao][0] if colegial else s
    layer('mangas',dy)
    poly(m,16,38,19,39,20,43,18,49,14,51,10,48,12,42)
    poly(b,16,38,19,39,18,44,14,48,11,47,13,42)
    poly(l,16,38,18,39,14,44,12,45,13,42)
    poly(m,44,39,47,38,51,42,53,48,48,51,45,48,44,44)
    poly(b,45,39,47,38,51,43,52,47,48,45,46,42)
    path(l,46,39,48,40,50,43)
    if sentado:
        poly(m,11,45,18,46,18,50,16,55,10,55,8,52,9,48)
        poly(b,11,45,15,46,11,49,15,48,16,50,10,52,9,51)
        poly(s,9,52,13,50,17,49,17,55,11,55)
        path(l,10,49,12,47)
        path(d,10,52,13,50,16,50)
        poly(punho,10,53,14,51,16,51,15,55,11,55)
        poly(m,45,46,52,45,54,49,54,53,52,55,46,55,44,50)
        poly(s,45,47,48,49,53,50,49,54,45,53)
        path(b,47,48,50,48,53,50)
        poly(punho,44,51,48,50,51,52,50,55,45,55)
    else:
        poly(m,11,45,18,45,18,50,17,52,11,52,9,50)
        poly(b,11,45,16,44,13,47,17,47,15,49,10,49)
        path(s,18,45,17,48,14,49,17,49)
        path(l,10,48,12,46,14,46)
        poly(punho,11,49,17,50,17,53,11,53)
        path(m,10,49,13,49,17,50)
        path(d,14,49,17,50)
        poly(l,10,48,12,46,15,45,13,47,14,47)
        poly(m,45,45,52,45,53,49,52,52,48,55,43,51)
        poly(s,45,46,47,48,51,49,49,52,44,50)
        path(b,51,47,52,49,51,51)
        path(m,48,46,50,48,52,48)
        poly(punho,43,50,46,47,51,51,48,54)
        path(d,46,47,48,49,51,51)
    finish()
    layer('ombros',dy,None)
    for lado in (1,-1):
        def x(i):
            return i if lado == 1 else 63-i
        path(ink,x(13),40,x(15),38,x(17),37)
        if colegial:
            path(ink,x(17),37,x(20),37)
            path(s,x(19),39,x(20),42)
            path(m,x(20),40,x(20),43)
        else:
            path(s,x(17),37,x(19),38,x(21),40)
        path(l if lado == 1 else b,x(15),39,x(18),38,x(19),38)
        path(b,x(16),40,x(18),39,x(19),39)
        path(m,x(19),40,x(20),42)
        path(m,x(20),43,x(19),47,x(18),49)
        path(s,x(19),44,x(18),48)
        if edicao == VETERANO and colegial:
            poly(deep,x(14),40,x(19),42,x(18),46,x(12),43)
            path(gold,x(13),42,x(18),44)
            path(lemon,x(14),42,x(15),43)
        elif edicao == VETERANO:
            for y in (41,43):
                path(gold,x(14),y,x(18),y+2)
                path(lemon,x(14),y,x(15),y)
        elif edicao == CHAMA and colegial:
            poly('#ed4824',x(11),47,x(14),42,x(14),45,x(17),40,x(16),45,
                 x(19),43,x(17),48,x(14),49)
            poly(orange,x(12),47,x(15),44,x(15),46,x(18),44,x(16),48,x(13),48)
            path(gold,x(13),47,x(14),46,x(14),47,x(16),46)
        elif edicao == CHAMA:
            poly(s,x(13),43,x(16),44,x(18),47,x(18),49,x(11),48)
            poly('#ff952b',x(11),47,x(14),41,x(14),45,x(18),42,x(16),46,x(13),48)
            path(lemon,x(12),47,x(13),45,x(13),47,x(15),45)
    if colegial or edicao == VETERANO:
        faixa = white if edicao == PADRAO else gold
        if sentado:
            path(faixa,10,54,12,52,14,52)
            path(faixa,46,51,49,52,50,54)
        else:
            path(faixa,11,50,13,50,16,51)
            path(faixa,46,49,49,52)
    finish()


def mangas_moletom(edicao,sentado):
    mangas_largas(edicao,sentado,False)


def mangas_jaqueta(edicao,sentado):
    mangas_largas(edicao,sentado,True)



ROUPAS = {
    'camiseta': (camiseta, mangas_camiseta),
    'jaleco': (jaleco, mangas_jaleco),
    'moletom': (moletom, mangas_moletom),
    'jaqueta': (jaqueta, mangas_jaqueta),
}
