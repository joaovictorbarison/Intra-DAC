import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import extrair_saidas_sem_parecer as sem_parecer  # noqa: E402


def evento(data, texto, id_tramitacao="t"):
    return {
        "data": data,
        "id_tramitacao": id_tramitacao,
        "texto": texto,
        "low": sem_parecer.normalizar(texto),
    }


class AnexacaoRegexTest(unittest.TestCase):
    def test_anexado_ao_projeto(self):
        self.assertTrue(
            sem_parecer.RE_ANEXACAO.search("Anexado ao Projeto de lei 974/2009")
        )

    def test_junte_se(self):
        texto = (
            "Publicado Despacho: Junte-se ESTE Projeto de Lei ao Projeto de Lei "
            "nº 974/2009, nos termos do artigo 179 parágrafo único da XIII CRI."
        )
        self.assertTrue(sem_parecer.RE_ANEXACAO.search(texto))

    def test_entrada_na_comissao_nao_anexa(self):
        self.assertFalse(
            sem_parecer.RE_ANEXACAO.search(
                "Entrada na Comissão de Constituição, Justiça e Redação."
            )
        )


class ColetarAnexacoesTest(unittest.TestCase):
    def test_primeira_saida_apos_a_anexacao(self):
        historico = {
            "1": [
                evento("2009-12-09", "Entrada na Comissão de Constituição"),
                evento("2010-10-20", "Anexado ao Projeto de lei 974/2009"),
                evento("2010-10-21", "Distribuído ao Deputado X"),
                evento("2013-03-15", "Aprovado o parecer da CCJ"),
            ]
        }
        brutas = [
            {
                "id_documento": "1",
                "data_anexacao": "2010-10-20",
                "id_tramitacao": "t",
                "texto_anexacao": "Anexado ao Projeto de lei 974/2009",
            }
        ]
        registros = sem_parecer.coletar_anexacoes(
            historico, ano="2010", anexacoes_brutas=brutas
        )
        self.assertEqual(len(registros), 1)
        self.assertEqual(registros[0]["saida_apos"]["data"], "2013-03-15")

    def test_sem_saida_apos_anexacao(self):
        historico = {
            "1": [
                evento("2010-10-20", "Anexado ao Projeto de lei 974/2009"),
                evento("2010-11-01", "Distribuído ao Deputado X"),
            ]
        }
        brutas = [
            {
                "id_documento": "1",
                "data_anexacao": "2010-10-20",
                "id_tramitacao": "t",
                "texto_anexacao": "Anexado ao Projeto de lei 974/2009",
            }
        ]
        registros = sem_parecer.coletar_anexacoes(
            historico, ano="2010", anexacoes_brutas=brutas
        )
        self.assertEqual(registros[0]["saida_apos"], {})


if __name__ == "__main__":
    unittest.main()
