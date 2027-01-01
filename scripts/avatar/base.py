"""Pincéis de João. Cada chamada de desenhar monta uma peça independente."""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

LARGURA, ALTURA = 64, 96
PADRAO, VETERANO, CHAMA = 'PADRAO', 'VETERANO', 'CHAMA'
EDICOES = (PADRAO, VETERANO, CHAMA)

# Cores fixas. A luz vem do alto à esquerda.
ink, dark = '#211933', '#34213a'
umber, cocoa, chest, toast, honey = '#48233a','#693139','#904332','#ba6037','#eb904d'
navy, steel, mist, ice, white = '#39345a','#706d99','#a8b3d5','#d8e7f3','#fffdf5'
grape, iris, lilac = '#7637b8','#a565ef','#ca91ff'
deep, twill, blue, azure, sky = '#282552','#353579','#3a53ab','#4876db','#69b0fa'
orange, gold, lemon = '#e97029','#ffb923','#fff48e'
walnut, wood, oak, maple, butter = '#653145','#994137','#ca622e','#f3963a','#ffcb69'
teal, jade, lime, mint = '#095368','#009a70','#61e836','#d3ff72'

# Marcadores opacos reservados. A primeira cor de cada linha é a amostra do site.
def slots(inicio, n):
    return tuple(f'#{i:06x}' for i in range(inicio, inicio+n))

PELE = peach, terra, russet, tan, sun, blush, lip, brow = slots(1, 8)
CABELO = h1, h0, h2, h3, h4 = slots(9, 5)
MALHA = t2, t1, t0, t3 = slots(14, 4)
IRIS = o0, o1, o2 = slots(18, 3)
LABIOS = b0, b1, b2 = slots(21, 3)

PELES = {
    'p1': 'fde0c7 e9ad9d b66060 f7c5a7 fff5dc fa9c8c 782e40 48233a',
    'p2': 'f5cba0 dc9580 a64e4e efad85 ffe6bc f58b73 722939 48233a',
    'p3': 'e3a97c bf7161 873641 d98757 ffcc87 ee774e 692c38 48233a',
    'p4': 'c68653 a1514a 6d303b b76942 f6b87a da624e 552035 361c31',
    'p5': '9a5f35 743840 4c2033 88432e e79c62 bf5044 361527 27162a',
    'p6': '764331 512239 311728 69352b d08253 a73f40 260f20 1c1123',
}
CORES_DO_CABELO = {
    'preto':    '2b2b33 1f1d2d 45425a 656381 968bad',
    'castanho': '6b4226 492638 904332 ba6037 eb904d',
    'ruivo':    'c2552b 883441 ed7732 ffa449 ffdf7d',
    'loiro':    'e8c15a bc733e ffdb70 fff2a3 fffede',
    'grisalho': 'b8b8c0 7f7892 ded9d6 fff2e1 fffffa',
    'azul':     '3f7be0 35439c 60adfa 88e7ff dafffc',
    'rosa':     'f08bb8 b84f85 ffafb3 ffe4c7 fffff3',
    'verde':    '3fae74 216377 78d885 beef80 f4ffbc',
}
CORES_DA_CAMISETA = {
    'lilas':    '8b6cf0 6043ba 432e81 c09aff',
    'azul':     '3b82f6 3152b7 243162 73ccff',
    'verde':    '22a06b 196478 19375a 86e688',
    'amarelo':  'f5b300 d26928 913a38 ffe479',
    'vermelho': 'e5484d ab3256 782342 ff926d',
    'cinza':    '8a8fa3 5b5d80 323455 c6c4cd',
    'preto':    '34313f 232138 171529 605675',
    'rosa':     'ec6fae ac428a 732863 ffadba',
}
CORES_DOS_OLHOS = {
    'castanho': '48233a 693139 ba6037',
    'preto':    '211933 39345a 706d99',
    'mel':      '7a3f1c c27a24 ffcb69',
    'verde':    '14584a 1f9a5f 8fe388',
    'azul':     '1c3f8f 2f7fe0 9adfff',
    'cinza':    '4b5573 8592b5 d8e7f3',
}
# Sem batom, a boca usa as cores da pele.
BATONS = {
    'rosa':     'a83a68 ee6f9b ffb3c8',
    'vermelho': '8f1731 d92f45 ff8a86',
    'vinho':    '4d1230 8c2450 cc5f86',
    'nude':     '8a4a40 c98070 f0b8a0',
}

def desenhar(funcao, *args):
    global telas
    telas = []
    funcao(*args)
    junto = Image.new('RGBA', (LARGURA, ALTURA))
    for tela in telas:
        junto.alpha_composite(tela)
    return junto

def layer(name, move=0, border=ink):
    global canvas, pen, yoff, edge
    canvas = Image.new('RGBA', (LARGURA, ALTURA))
    telas.append(canvas)
    pen = ImageDraw.Draw(canvas)
    yoff, edge = move, border

def finish():
    if edge:
        alpha = canvas.getchannel('A')
        # Só os quatro vizinhos, para preservar os degraus.
        mask = ImageChops.lighter(alpha.filter(ImageFilter.Kernel(
            (3,3), (0,0,0, 1,1,1, 0,0,0), 1)), alpha.filter(ImageFilter.Kernel(
            (3,3), (0,1,0, 0,1,0, 0,1,0), 1)))
        canvas.paste(edge, mask=ImageChops.subtract(mask, alpha))
    if yoff:
        moved = Image.new('RGBA', canvas.size)
        moved.paste(canvas, (0, yoff))
        canvas.paste(moved)

def rect(c,x,y,r=None,b=None):
    pen.rectangle((x,y,r if r is not None else x,b if b is not None else y), c)

def rows(c,y,*spans):
    for i, span in enumerate(spans):
        for x,r in zip(span[::2],span[1::2]):
            rect(c,x,y+i,r)

def path(c,*xy):
    pen.line(xy, fill=c)

def poly(c,*xy):
    pen.polygon(xy, fill=c)

