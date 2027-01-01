from base import *

def bequer(edicao):
    borda, fundo, liquido, reflexo = {
        PADRAO: (teal,jade,lime,mint),
        VETERANO: (deep,'#293370','#385dbc','#83ddff'),
        CHAMA: ('#872339','#c02337','#fd5927','#ffdd52'),
    }[edicao]
    layer('beaker')
    rows(borda,51,(48,58),(49,58),(50,57))
    rect(borda,50,54,58,64)
    rect(borda,51,65,57)
    rect('#8cdbe4',51,54,57,63)
    rect('#d5ffff',51,54,54,57)
    rect(ice,48,51,58)
    rect(white,50,51,53)
    rect('#77bddd',51,52,58)
    rect(fundo,51,58,57,64)
    rect(liquido,51,58,56,62)
    rect(reflexo,51,58,55)
    rect(reflexo,52,59,56)
    rect(liquido,52,63,55)
    rect(white,51,54,51,56)
    rect(white,51,59,51,61)
    rect(white,56,55,58)
    rect(ice,57,57,58)
    rect(white,56,60,58)
    rect(ice,57,62,58)
    rect(ice,51,64,52)
    rect(ice,53,65,56)
    rect(white,52,54)
    rect('#d5ffff',53,56,55,57)
    rect('#8cdbe4',55,56)
    rect(liquido,54,55)
    rect(fundo,54,57)
    rect(reflexo,54,61,55)
    rect(ice,58,52)
    rect('#8cdbe4',57,53,58)
    rect(white,50,52)
    rect('#8cdbe4',52,57)
    rect(reflexo,52,62)
    if edicao == VETERANO:
        rect(gold,48,51,58)
        rect(lemon,50,51,53)
        rect(gold,51,64,57)
        rows(gold,58,(54,54),(53,55),(54,54))
        rect(lemon,54,59)
    elif edicao == CHAMA:
        path(orange,50,52,58,52)
        rect(gold,51,52,55)
        rows(orange,54,(53,53),(53,54),(53,54,56,56),(52,56))
        rows(lemon,56,(54,54),(53,55),(54,55),(54,54))
    finish()


def livro(edicao):
    # Três lombadas desencontradas, com um marcador entre as páginas.
    alto, meio, baixo = {
        PADRAO: (('#9e2648','#e43e48','#ff9271'),(twill,azure,sky),(wood,orange,gold)),
        VETERANO: ((deep,'#304688','#5979bd'),(wood,gold,lemon),(deep,twill,blue)),
        CHAMA: (('#911934','#ef4420','#ff9830'),('#6a2341','#992841','#db4531'),
                ('#ac3027',orange,gold)),
    }[edicao]
    layer('livros')
    for x,y,(s,b,l) in [(50,61,baixo),(48,56,meio),(49,51,alto)]:
        r = min(x + 9, 58)
        rect(ink,x,y,r,y+4)
        rect(s,x,y,r,y+3)
        rect(b,x,y,r)
        rect(l,x,y,x+5)
        rect(b,x,y+1,x+1,y+2)
        rect(ice,x+3,y+1,r-1,y+2)
        rect(white,x+3,y+1,x+7)
        rect(mist,r-2,y+2,r-1)
        rect(b,x+2,y+3,r)
        rect(l,x,y+1)
        rect(s,x,y+3,x+1)
        rect(s,r,y+2,r,y+3)
    rect(baixo[0],50,65,58)
    rect(alto[1],51,50,57)
    rect(alto[2],51,50,53)
    if edicao == VETERANO:
        for y in (51,61):
            rect(gold,50,y,50,y+3)
            rect(lemon,50,y)
        rect(gold,56,52,57,55)
        rect(lemon,56,52)
        rect(gold,57,56)
    elif edicao == CHAMA:
        rows(gold,48,(55,55),(55,56),(54,56,58,58),(54,58),(55,57))
        rect(lemon,56,50,56,51)
        path(orange,54,57,55,59,55,60)
        rect(gold,55,57,55,58)
    else:
        rect('#b32a4a',55,57,56,60)
        rect('#ff5950',55,57,55,59)
    finish()


def planta(edicao):
    sombra, cor, luz, faixa = {
        PADRAO: (wood,oak,'#ff9253',butter),
        VETERANO: (deep,blue,azure,gold),
        CHAMA: ('#8b233e','#e93f25',orange,gold),
    }[edicao]
    layer('vaso')
    rows(sombra,58,(48,58),(48,58),(48,58),*[(49,57)]*4,(50,56))
    rect(cor,49,61,55,64)
    rect(luz,50,61,51,64)
    rect(umber,49,58,57)
    if edicao == VETERANO:
        rect(gold,48,60,58)
        rows(gold,62,(53,53),(52,54),(53,53))
        rect(lemon,53,63)
    elif edicao == CHAMA:
        rows(gold,61,(54,54),(52,52,54,55),(52,55),(53,54))
        rect(lemon,53,63,53,64)
    finish()

    layer('folhas')
    rows(teal,47,(54,55),(53,55),(52,55),(52,55),(48,49,52,54),
         (48,50,52,54),(48,54,57,58),(49,54,56,58),(50,58),
         (52,56),(49,57),(48,51,53,53,55,58))
    rows(jade,47,(54,55),(53,55),(52,54),(52,54),(48,49,52,53),
         (48,50,52,53),(49,51,52,53,57,58),(50,51,53,53,56,57),
         (51,52,55,56),(53,54),(49,51,55,57))
    rows(lime,47,(54,55),(53,54),(52,53),(52,52),(48,49,52,52),
         (49,50),(50,51,57,58),(56,56))
    rect(mint,53,48)
    rect(mint,48,51)
    rect(lime,49,57,50)
    rect(cor,49,59,57)
    rect(luz,49,59,52)
    rect(faixa,50,59)
    if edicao == VETERANO:
        rect(gold,49,60,57)
        rect(lemon,50,60,52)
    finish()


def caneca(edicao):
    sombra, cor, luz, brilho = {
        PADRAO: ('#8c2140','#e6394b','#ff675d','#ffba87'),
        VETERANO: (deep,blue,azure,gold),
        CHAMA: ('#a42b34','#fa5925',orange,gold),
    }[edicao]
    layer('alca',border=None)
    rows(ink,56,(55,57),(55,58),*[(55,59)]*5,(55,58),(55,57))
    rect(cor,56,57,57)
    rect(brilho,56,57)
    rect(luz,58,58,58,60)
    rect(cor,58,61)
    rect(sombra,56,62,57)
    rect('#00000000',57,59,57,60)
    finish()
    layer('caneca')
    rows(sombra,55,(49,54),*[(48,55)]*9,(49,54))
    rect(cor,48,57,53,63)
    rect(luz,48,58,49,62)
    rect(brilho,49,58,49,60)
    rect(ice,49,55,54)
    rect(white,48,56,55)
    rect(cocoa,49,56,54)
    rect(toast,49,56,51)
    rect(brilho,49,57,53)
    rect(luz,49,64,52)
    rect(white,48,57)
    rect(white,49,58)
    rect(ice,54,57,55)
    if edicao == VETERANO:
        rect(gold,48,57,55)
        rect(gold,49,64,54)
        rows(gold,59,(52,52),(51,53),(50,54),(52,52))
        rect(lemon,52,60)
    elif edicao == CHAMA:
        rows(gold,58,(52,52),(52,53),(50,50,52,53),(50,54),(50,54),(51,53))
        rect(lemon,52,61,52,63)
    else:
        rows(white,59,(51,51,53,53),(50,54),(51,53),(52,52))
    finish()

    layer('vapor',border=None)
    path('#ae8bb6',52,46,50,48,50,50,52,52,52,53)
    path(white,51,46,49,48,49,50,51,52,51,53)
    path('#ae8bb6',56,48,55,49,55,50,56,51,56,52,55,53)
    path(white,55,48,54,49,54,50,55,51,55,52,54,53)
    finish()


def luminaria(edicao):
    sombra, cor, luz, brilho = {
        PADRAO: ('#8b2a46','#ea4352','#ff7756','#ffc885'),
        VETERANO: (deep,blue,azure,gold),
        CHAMA: ('#a52a3b','#ee5026',orange,gold),
    }[edicao]
    layer('braco')
    path(navy,54,46,58,54,53,63)
    path(steel,53,46,57,54,52,63)
    rect(navy,56,53,58,55)
    rows(sombra,63,(51,56),(49,58),(49,58))
    rect(cor,51,63,55)
    rect(luz,49,64,56)
    rect(brilho,50,64,53)
    rect(white,50,64)
    path(mist,54,58,52,62)
    rect(sombra,55,53,57,55)
    rect(luz,56,53,57,54)
    rect(brilho,56,53)
    finish()

    layer('cupula')
    rows(sombra,44,(52,53),(51,54),(49,54),(48,53),(48,53),
         (49,54),(51,54),(53,54))
    rows(cor,45,(51,52),(49,52),(48,52),(48,53),(50,53),(52,53))
    rows(luz,46,(49,51),(48,50),(49,49))
    rect(brilho,49,46)
    if edicao != PADRAO:
        rows(gold,47,(48,48),(49,50),(51,52),(53,54))
    finish()

    layer('luz',border=None)
    rows(gold,49,(48,48),(48,50),(48,52),(49,53),(50,51))
    rows(lemon,50,(48,49),(48,51),(49,51))
    rect(white,49,51,50,52)
    rect(gold,47,54,48)
    rect(lemon,47,55)
    rect(gold,51,55,51,57)
    rect(lemon,51,55,51,56)
    rect(gold,53,54)
    if edicao == CHAMA:
        rect(lemon,48,48)
        rect(gold,53,46)
        rect(lemon,52,47)
        rect(orange,50,47,51,47)
        rect(lemon,56,54)
        rect(gold,56,64)
    finish()


def balao(edicao):
    sombra, cor, luz, brilho = {
        PADRAO: ('#4e2696','#9651e1','#c981ff','#ffc9f8'),
        VETERANO: (deep,blue,azure,'#71f2ff'),
        CHAMA: ('#9d2341','#f04b26',orange,lemon),
    }[edicao]
    layer('vidro')
    rows(teal,47,(51,55),(51,55),*[(52,54)]*6,(51,55),(50,56),
         (49,57),*[(48,58)]*5,(49,57),(50,56),(51,55))
    rect(ice,51,47,55)
    rect(white,51,47,52)
    rect('#8cdbe4',52,48,54,55)
    rect(white,52,49,52,54)
    rect('#d5ffff',53,49,53,54)
    rect(gold if edicao != PADRAO else grape,52,51,54)
    rows('#8cdbe4',55,(51,55),(50,56),(49,57),*[(49,57)]*5,(50,56))
    rows('#d5ffff',55,(52,54),(51,55),(50,56),(50,56))
    rows(sombra,58,*[(49,57)]*5,(50,56),(51,55))
    rect(cor,49,58,56,61)
    rect(luz,50,58,56,59)
    rect(brilho,51,58,55)
    rect(cor,50,62,55)
    rect(luz,51,61,52,62)
    rect(white,50,57,51)
    rect(white,49,58,49,60)
    rect(ice,50,61)
    rect(ice,57,57,57,58)
    rect(ice,56,62)
    rect('#8cdbe4',52,64,55)
    rect(white,54,60)
    rect(brilho,55,61)
    rect(ice,51,56)
    rect(white,52,56)
    rect(white,50,59)
    rect(ice,53,64,54)
    rect('#8cdbe4',58,60,58,61)
    if edicao == VETERANO:
        rect(gold,51,47,55)
        rect(lemon,51,47,52)
        rows(gold,60,(53,53),(52,54),(53,53))
    elif edicao == CHAMA:
        rows(gold,56,(54,54),(53,54),(52,52,54,55),(52,55),(53,55))
        rect(lemon,54,59,54,60)
    finish()


def gato(edicao):
    sombra, pelo, luz, peito, coleira = {
        PADRAO: (toast,'#f18a39',butter,white,'#dc2949'),
        VETERANO: (deep,'#414479','#747eb0',ice,gold),
        CHAMA: ('#a62a39','#f15420','#ffac2e',lemon,gold),
    }[edicao]
    layer('corpo')
    rows(sombra,57,(51,55),(50,55),(50,55),(49,56,58,58),
         *[(48,56,58,58)]*3,(48,58),(48,57),(49,56))
    rect(pelo,49,60,55,63)
    rect(luz,48,61,49,62)
    rect(sombra,49,63,50,64)
    rect(peito,51,60,54,61)
    rect(peito,52,62,53,63)
    rect(coleira,50,60,55)
    rect(gold,52,61)
    rect(white,52,60)
    rect(luz,51,63,51,64)
    rect(luz,53,63,53,64)
    rect(sombra,48,62,49)
    rect(pelo,56,63,56,64)
    rect(pelo,58,58,58,62)
    rect(peito,58,58,58,59)
    rect(sombra,58,61)
    rect(pelo,57,63,58)
    rect(umber,52,64,52,65)
    rect(sombra,55,63,55,64)
    rect(pelo,50,64)
    rect(pelo,54,64)
    rect(luz,49,64)
    rect(sombra,56,62)
    rect(peito,50,65,51)
    rect(peito,53,65,54)
    finish()

    layer('focinho')
    rows(pelo,48,(48,48,56,56),(48,49,55,56),(48,50,54,56),
         *[(48,56)]*6,(49,55),(50,54))
    rows(luz,49,(48,48,56,56),(48,49,55,56),(48,55),(48,55),(48,55))
    rows('#f58484',50,(49,49,55,55),(49,50,54,55))
    rect(sombra,52,51,52,52)
    rect(sombra,56,52,56,55)
    rect(luz,48,52,49,55)
    rect(ink,50,53,50,54)
    rect(ink,54,53,54,54)
    rows(peito,54,(52,52),(50,54),(49,55),(51,53))
    rect(umber,52,55)
    rect(sombra,48,55,49)
    rect(sombra,55,55,56)
    rect(sombra,50,57)
    rect(sombra,54,57)
    rect(luz,48,54)
    rect(luz,56,54)
    rect(luz,55,53)
    if edicao == VETERANO:
        rect('#acaad2',49,52,50)
        rect('#acaad2',54,52,55)
        rect(gold,49,53,49,54)
        rect(gold,55,53,55,54)
        rect(lemon,49,53)
        rect(lemon,55,53)
        rect(ice,51,54,53)
    elif edicao == CHAMA:
        rect(gold,51,51)
        rect(lemon,52,52)
        rect(gold,53,51)
        rect(white,51,56,53)
    finish()


MESA = {
    'livro': livro, 'bequer': bequer, 'planta': planta, 'caneca': caneca,
    'luminaria': luminaria, 'balao': balao, 'gato': gato,
}
