"""Grava frontend/lib/avatar-desenho.ts. Precisa de Python 3.10+ e Pillow: python -B scripts/avatar/gerar.py."""
import json
from pathlib import Path
from tempfile import NamedTemporaryFile

import base
import corpo
from cabelos import CABELOS
from roupas import ROUPAS
from oculos import ROSTOS
from chapeus import CABECAS
from objetos import MESA
from rosto import PARTES


# Um caractere por número pequeno. De 80 em diante, "~" e dois dígitos na base 80.
ALFABETO = [chr(c) for c in range(35, 126) if chr(c) not in '\\`$'][:80]


def numero(v):
    return ALFABETO[v] if v < 80 else '~' + ALFABETO[v//80] + ALFABETO[v%80]


def gerar():
    # Zero é transparente. As rampas vêm antes das cores fixas.
    rampas = base.PELE + base.CABELO + base.MALHA + base.IRIS + base.LABIOS
    indices = {c: i for i,c in enumerate(rampas, 1)}
    camadas, cortes = {}, {}

    def gravar(nome, fn, *args):
        if fn is None:
            return
        im = base.desenhar(fn, *args)
        pixels = im.load()
        tracos, anterior = [], 0
        for y in range(im.height):
            x = 0
            while x < im.width:
                inicio = x
                rgba = pixels[x,y]
                while x < im.width and pixels[x,y] == rgba:
                    x += 1
                if rgba[3]:
                    cor = '#%02x%02x%02x' % rgba[:3]
                    indice = indices.setdefault(cor, len(indices)+1)
                    lugar = y*im.width + inicio
                    tracos.extend(map(numero, (lugar-anterior, x-inicio, indice)))
                    anterior = y*im.width + x
        camadas[nome] = ''.join(tracos)

    for fn in (corpo.cadeira, corpo.pernas, corpo.pescoco, corpo.cabeca,
               corpo.mesa, corpo.caderno, corpo.maos_em_pe, corpo.maos_sentado):
        gravar(fn.__name__, fn)

    for campo, opcoes in PARTES.items():
        for nome, fn in opcoes.items():
            gravar(campo+'/'+nome, fn)

    for ed in base.EDICOES:
        sufixo = '' if ed == base.PADRAO else ':' + ed.lower()
        if ed == base.PADRAO:  # cabelo não tem edição
            for nome, (tras, frente) in CABELOS.items():
                gravar('tras/'+nome, tras, ed)
                gravar('frente/'+nome, frente, ed)
        for nome, (tronco, mangas) in ROUPAS.items():
            for pose in ('em-pe','sentado'):
                chave = pose+'/'+nome+sufixo
                gravar('roupa/'+chave, tronco, ed, pose == 'sentado')
                gravar('mangas/'+chave, mangas, ed, pose == 'sentado')
        for nome, fn in ROSTOS.items():
            gravar('rosto/'+nome+sufixo, fn, ed)
        for nome, (fn, corte) in CABECAS.items():
            gravar('chapeu/'+nome+sufixo, fn, ed)
            cortes[nome+sufixo] = corte
        for nome, fn in MESA.items():
            gravar('objeto/'+nome+sufixo, fn, ed)

    def compacto(valor):
        return json.dumps(valor, separators=(',',':'))

    destino = Path(__file__).resolve().parents[2] / 'frontend/lib/avatar-desenho.ts'
    destino.parent.mkdir(exist_ok=True)
    # Troca o arquivo de uma vez: o portal aberto nunca lê metade.
    with NamedTemporaryFile('w', dir=destino.parent, encoding='utf-8', delete=False) as arq:
        def exportar(nome, tipo, valor):
            print(f'export const {nome}: {tipo} = {compacto(valor)};', file=arq)

        print('// Gerado por scripts/avatar/gerar.py. Edite os desenhos lá, não aqui.', file=arq)
        for nome, paleta in [('peles',base.PELES), ('cabelos',base.CORES_DO_CABELO),
                             ('camisetas',base.CORES_DA_CAMISETA),
                             ('iris',base.CORES_DOS_OLHOS), ('batons',base.BATONS)]:
            exportar(nome, 'Record<string, string[]>', {k: ['#'+c for c in v.split()] for k,v in paleta.items()})
        exportar('fixas', 'string[]', list(indices)[len(rampas):])
        exportar('alfabeto', 'string', ''.join(ALFABETO))
        exportar('cortes', 'Record<string, number>', cortes)
        print('// Cada traço: pixels pulados, largura e índice da cor. Quem lê é o avatar.ts.', file=arq)
        print('export const camadas: Record<string, string> = {', file=arq)
        for nome, dados in camadas.items():
            print(f'  "{nome}": {compacto(dados)},', file=arq)
        print('};', file=arq)
    temporario = Path(arq.name)
    temporario.chmod(0o644)
    temporario.replace(destino)


if __name__ == '__main__':
    gerar()
