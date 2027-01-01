from base import *


# Do avesso até a luz da costura.
_UNIFORME = {
    VETERANO: ('#161533','#232551','#344980','#5174b7','#90c2f5'),
    CHAMA: ('#6a1b39','#b32939','#f35626','#ff9230','#ffdc60'),
}


def fone(edicao):
    escuro, sombra, cor, luz, brilho = {
        PADRAO: ('#272042','#47377b','#7850c7','#ad8aff','#e4cbff'),
        **_UNIFORME,
    }[edicao]
    aro, reflexo = {
        PADRAO: ('#21cfcd','#acfff1'),
        VETERANO: (gold,lemon),
        CHAMA: (orange,lemon),
    }[edicao]
    layer('haste')
    rows(escuro,1,(26,37),(22,41),(20,43),(18,45),(17,24,39,46),
         (16,21,42,47),(15,19,44,48),(15,18,45,48),(14,17,46,49),
         (14,16,47,49),(13,16,47,50),(13,16,47,50))
    rows(cor,1,(26,37),(22,41),(20,25,38,43),(18,21,42,45),
         (17,19,44,46),(16,18,45,47),(15,16,47,48),(15,16,47,48),(14,15,48,49))
    rows(luz,1,(26,35),(22,29),(20,23),(18,20),(17,18),(16,16))
    rect(brilho,24,2,27)
    rect(aro,28,3,35)
    rows(navy,5,(21,42),(19,24,39,44),(18,21,42,45),
         (17,20,43,46),(16,19,44,47),(16,18,45,47))
    rect(escuro,23,5,40)
    for x in (13,47):
        rect(escuro,x,12,x+3,20)
        rect(sombra,x,11,x+2,15)
        rect(cor,x,11,x,14)
        rect(aro,x,13,x+2)
        rect(mist,x+1,16,x+2,18)
        rect(white,x+1,16,x+1,17)
    finish()

    layer('conchas')
    # Almofadas junto às têmporas, placas por fora.
    for x in (10,44):
        rows(escuro,18,(x+3,x+6),(x+1,x+7),(x,x+8),
             *[(x,x+8)]*7,(x+1,x+7),(x+2,x+6))
        rect(navy,x+2,19,x+6,20)
        rect(steel,x+3,18,x+5)
    for x in (10,47):
        rows(sombra,19,(x+2,x+4),(x+1,x+5),*[(x,x+6)]*6,
             (x+1,x+5),(x+2,x+4))
        rect(cor,x+1,20,x+4,26)
        rect(ink,x+5,21,x+5,25)
        rect(luz,x+1,22,x+1,24)
        rect(luz,x+1,20,x+3)
        rect(luz,x,21,x,24)
        rect(brilho,x+1,21)
        rect(escuro,x+2,22,x+4,25)
        rect(aro,x+2,22,x+3,25)
        rect(reflexo,x+2,22,x+2,23)
        rect(sombra,x+1,26,x+4)
        rect(cor,x+2,27,x+4)
        if edicao == VETERANO:
            rect(gold,x,21,x,25)
            rect(lemon,x,21)
            rows(gold,22,(x+3,x+3),(x+2,x+4),(x+3,x+3))
        elif edicao == CHAMA:
            rows(gold,21,(x+3,x+3),(x+3,x+4),(x+1,x+4),(x+1,x+4),(x+2,x+3))
            rect(lemon,x+2,24,x+3)
    finish()


def gorro(edicao):
    fundo, sombra, cor, luz, brilho = {
        PADRAO: ('#531d49','#95274b','#d9385e','#fa6580','#ffac94'),
        **_UNIFORME,
    }[edicao]
    # Malha justa: acompanha a cabeça e sobra um pouco no alto.
    layer('malha')
    rows(sombra,1,(27,36),(24,40),(21,42),(20,43),(19,44),(18,45),(17,46),*[(17,46)]*4)
    rows(cor,1,(27,34),(24,37),(21,39),(20,40),(19,41),(18,41),(17,42),*[(17,42)]*4)
    rows(luz,2,(26,30),(23,28),(22,26),(21,25),(20,24),(19,23),(19,22),(18,21))
    rows(brilho,3,(25,27),(23,25),(22,23))
    for x in (28,33,38):
        path(sombra,x,4,x-1,7,x-1,11)
    path(fundo,42,4,44,7,44,11)
    finish()

    layer('dobra')
    rows(fundo,10,(17,46),*[(15,48)]*6,(16,47))
    rows(sombra,10,(18,45),*[(16,47)]*6)
    rows(cor,10,(18,40),*[(16,42)]*5)
    for x in range(17,47,3):
        rect(luz if x < 34 else cor,x,11,x,15)
        rect(sombra if x < 40 else fundo,x+1,11,x+1,16)
    rect(luz,19,10,33)
    rect(brilho,20,10,26)
    if edicao == VETERANO:
        rect(gold,16,16,47)
        rect(lemon,17,16,26)
    # Etiqueta costurada na dobra.
    rect(fundo,35,11,42,16)
    rect(white,35,11,41,15)
    rect(mist,35,15,41)
    if edicao == CHAMA:
        rows(orange,11,(38,38),(37,38),(37,39),(36,40),(37,39))
        rect(gold,38,14,38,15)
    else:
        if edicao == VETERANO:
            rows(gold,12,(38,38),(37,39),(38,38))
        else:
            rows(cor,11,(38,38),(38,38),(37,39),(37,39))  # uma gota
    finish()


def bone(edicao):
    avesso, sombra, cor, luz, brilho = {
        PADRAO: ('#12334c','#0b6163','#159673','#41d797','#93f3ac'),
        **_UNIFORME,
    }[edicao]
    # Copa de painéis, justa na cabeça.
    layer('paineis')
    rows(sombra,2,(26,37),(23,40),(21,42),(19,44),(18,45),(17,46),*[(17,47)]*3,*[(16,47)]*4,(38,47),(41,47))
    rows(cor,2,(26,34),(23,37),(21,39),(19,40),(18,41),(17,41),*[(17,42)]*3,*[(16,42)]*4)
    rows(luz,3,(25,29),(22,26),(21,24),(20,23),(19,22),(18,21),(18,20),(18,19),(17,18))
    rows(brilho,4,(23,25),(22,23),(21,21))
    path(sombra,36,3,39,7,40,13)
    path(luz,38,4,41,8,42,11)
    path(avesso,45,8,45,15)
    rect(sombra,30,1,33)
    rect(luz,30,1,31)
    finish()

    # Aplique com um Erlenmeyer, virado para o lado da aba.
    layer('aplique',0,None)
    rows(avesso,4,(25,33),*[(24,34)]*6,(25,33))
    rows(white,5,(27,31),(28,30),(28,30),(27,31),(26,32),(26,32))
    tinta = {PADRAO:jade,VETERANO:gold,CHAMA:orange}[edicao]
    rows(tinta,8,(28,30),(27,31),(27,31))
    finish()

    # Aba curva, puxada para a esquerda.
    layer('aba')
    rows(avesso,12,(20,36),(14,39),(10,41),(8,42),(7,41),(7,30),(8,17))
    rows(sombra,12,(20,36),(14,39),(10,41),(8,41),(7,27),(7,13))
    rows(cor,12,(19,35),(13,37),(10,38),(8,26),(7,14))
    rows(luz,12,(19,30),(13,24),(10,18),(8,13),(7,9))
    rows(brilho,13,(16,20),(12,14))
    if edicao != PADRAO:
        rows(gold,14,(31,40),(20,30),(12,19),(8,11))
        rect(lemon,20,15,25)
    finish()


def cartola(edicao):
    fundo, sombra, cor, luz, brilho = {
        PADRAO: ('#241939','#34265c','#563788','#8455b3','#c789fa'),
        VETERANO: _UNIFORME[VETERANO],
        CHAMA: ('#411b3a','#782037','#c22c32','#fe6127','#ffbc39'),
    }[edicao]
    layer('cilindro')
    rows(fundo,1,(19,44),(17,46),*[(17,46)]*3,*[(18,45)]*4,*[(19,44)]*5)
    rows(sombra,1,(19,44),(17,46),*[(17,43)]*3,*[(18,42)]*5)
    poly(cor,17,2,36,2,34,4,33,9,19,9)
    rect(luz,18,2,44)
    rect(brilho,21,2,27)
    rect(luz,20,3,23,8)
    rect(brilho,20,3,21,5)
    path(cor,42,3,42,5,41,8)
    fita = {PADRAO:'#1cc9bc',VETERANO:gold,CHAMA:'#ffb42a'}[edicao]
    rect(fundo,18,8,45,12)
    rect(fita,18,9,45,11)
    rect(teal if edicao == PADRAO else oak,41,9,45,11)
    finish()

    layer('aba')
    rows(fundo,12,(10,15,48,53),(9,54),(10,53),(12,51),(16,47))
    rows(sombra,12,(10,14,49,53),(9,19,44,54),(11,52),(17,46))
    rows(cor,13,(10,17,46,52),(13,39),(18,30))
    rect(luz,11,13,16)
    rect(luz,17,14,32)
    rect(brilho,18,14,22)
    if edicao == VETERANO:
        rect(gold,12,14,51)
        rect(lemon,18,14,26)
    if edicao == CHAMA:
        for x in (12,47):
            rows(orange,10,(x+2,x+2),(x+2,x+3),(x,x,x+2,x+3),(x,x+4),(x+1,x+3))
            rect(gold,x+2,13,x+3)
    finish()

    # Óculos de laboratório presos na fita.
    layer('lentes')
    rect(wood,29,9,34,10)
    rect(gold,29,9,34)
    for x in (21,33):
        rows(wood,6,(x+2,x+6),(x+1,x+7),*[(x,x+8)]*4,(x+1,x+7),(x+2,x+6))
        rows(gold,6,(x+2,x+6),(x+1,x+7),*[(x,x+7)]*4,(x+1,x+6))
        rect(lemon,x+2,6,x+5)
        rows(teal,7,(x+2,x+6),*[(x+1,x+7)]*4,(x+2,x+6))
        vidro = '#31bfde' if edicao != CHAMA else '#ff7642'
        rect(vidro,x+2,8,x+6,10)
        path('#acfffa' if edicao != CHAMA else lemon,x+2,10,x+4,8,x+5,8)
        rect(white,x+2,8,x+3)
        rect(ice,x+5,11)
        rect(lemon,x,8,x,10)
        rect(white,x+4,6)
    finish()


def capelo(edicao):
    fundo, sombra, cor, luz, brilho = {
        PADRAO: ('#1c1937','#292648','#403967','#60558c','#9e90ca'),
        **_UNIFORME,
    }[edicao]
    layer('barrete')
    rect(fundo,15,8,48,15)
    rows(fundo,16,(16,22,41,47),(16,19,44,47))
    rows(sombra,11,(16,19,44,46),(16,22,41,46),(16,27,36,46),
         (16,46),(16,24,39,46),(17,19,44,45))
    path(cor,18,12,18,15,20,14,23,14)
    if edicao != PADRAO:
        rows(gold,14,(24,39),(19,23,40,44),(16,18,45,47))
        rect(lemon,24,14,30)
    finish()

    layer('placa')
    rows(fundo,1,(30,33),(26,37),(22,41),(18,45),(14,49),(10,53),
         (6,57),(6,57),(10,53),(14,49),(18,45),(22,41),(26,37),(30,33))
    rows(cor,1,(30,33),(26,37),(22,41),(18,45),(14,49),(10,53),
         (6,57),(10,53),(14,49),(18,45),(22,41),(26,37),(30,33))
    poly(luz,8,7,30,1,34,1,23,7,19,9)
    rows(brilho,3,(22,25),(18,21),(14,17),(10,13))
    rows(sombra,7,(49,57),(43,53),(39,49),(35,45),(31,41),(29,37),(30,33))
    if edicao == VETERANO:
        for i in range(6):
            rect(gold,7+4*i,7+i,10+4*i)
            rect(gold,53-4*i,7+i,56-4*i)
        rect(lemon,15,9,18)
    elif edicao == CHAMA:
        rows(gold,5,(21,24),(16,22,25,27),(12,25),(17,21),(21,23))
        rect(lemon,17,7,22)
    finish()

    layer('borla',border=umber)
    path(gold,31,7,42,8,51,11,51,20)
    rect(orange,31,6,34,7)
    rect(lemon,31,6,33)
    rect(lemon,37,8,41)
    rect(gold,50,19,52,21)
    rect(lemon,50,19,51)
    rows(orange,22,(50,52),(50,52),*[(49,53)]*4,(49,50,52,53))
    rect(gold,50,23,51,27)
    rect(lemon,50,23,50,25)
    rect(wood,52,24,52,27)
    rect(gold,53,26,53,28)
    rect(orange,50,28)
    rect(wood,50,22,52)
    rect(lemon,51,20)
    rect(orange,51,17)
    finish()


# Primeira linha visível do cabelo.
CABECAS = {
    'fone': (fone, 0),
    'gorro': (gorro, 14),
    'bone': (bone, 16),
    'cartola': (cartola, 13),
    'capelo': (capelo, 7),
}
