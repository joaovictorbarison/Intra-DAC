import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import extrair_remanescentes as remanescentes  # noqa: E402


def evento(data, tipo, sigla="", texto=""):
    return (data, "t" + data, tipo, sigla, texto)


class AvaliarAbertosTest(unittest.TestCase):
    def test_entrada_sem_saida_fica_aberta(self):
        eventos = {
            "1": [evento("2024-03-10", "entrada", "CCJR", "Entrada na CCJR")],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertIn("1", abertos)
        self.assertEqual(abertos["1"]["data_entrada"], "2024-03-10")

    def test_saida_anterior_fecha_o_ciclo(self):
        eventos = {
            "1": [
                evento("2024-03-10", "entrada", "CCJR"),
                evento("2025-05-01", "saida"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertNotIn("1", abertos)

    def test_reentrada_depois_da_saida_abre_novo_ciclo(self):
        eventos = {
            "1": [
                evento("2023-01-10", "entrada", "CCJR"),
                evento("2023-06-01", "saida"),
                evento("2025-02-02", "entrada", "CCJR"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertEqual(abertos["1"]["data_entrada"], "2025-02-02")

    def test_entrada_em_outra_comissao_nao_conta(self):
        eventos = {
            "1": [
                evento("2024-01-01", "entrada", "CFOP"),
                evento("2025-01-01", "entrada", "CCJR"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertEqual(abertos["1"]["data_entrada"], "2025-01-01")

    def test_entrada_em_outra_comissao_depois_fecha_o_ciclo(self):
        eventos = {
            "1": [
                evento("2024-01-01", "entrada", "CCJR"),
                evento("2025-01-01", "entrada", "CFOP"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertNotIn("1", abertos)

    def test_reentrada_na_mesma_comissao_nao_fecha(self):
        eventos = {
            "1": [
                evento("2024-01-01", "entrada", "CCJR"),
                evento("2025-01-01", "entrada", "CCJR"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertEqual(abertos["1"]["data_entrada"], "2024-01-01")

    def test_anexacao_fecha_o_ciclo(self):
        eventos = {
            "1": [
                evento("2009-12-09", "entrada", "CCJR"),
                evento("2010-10-20", "anexacao", texto="Anexado ao Projeto de lei 974/2009"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertNotIn("1", abertos)

    def test_ordem_do_dia_fecha_o_ciclo(self):
        eventos = {
            "1": [
                evento("2012-06-22", "entrada", "CCJR"),
                evento("2012-10-23", "ordem_dia"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertNotIn("1", abertos)

    def test_ordem_do_dia_antes_da_entrada_nao_fecha(self):
        eventos = {
            "1": [
                evento("2012-01-01", "ordem_dia"),
                evento("2012-06-22", "entrada", "CCJR"),
            ],
        }
        abertos = remanescentes.avaliar_abertos(eventos, "CCJR")
        self.assertIn("1", abertos)


class OrdemDiaRegexTest(unittest.TestCase):
    def test_constando_na_ordem_do_dia(self):
        self.assertTrue(remanescentes.RE_ORDEM_DIA.search("CONSTANDO NA ORDEM DO DIA"))

    def test_sessao_incluido_na_ordem_do_dia(self):
        self.assertTrue(
            remanescentes.RE_ORDEM_DIA.search(
                "147ª Sessão Ordinária – incluído na Ordem do Dia"
            )
        )

    def test_texto_comum_nao_casa(self):
        self.assertFalse(
            remanescentes.RE_ORDEM_DIA.search(
                "Entrada na Comissão de Constituição, Justiça e Redação"
            )
        )


class CongressoComissoesTest(unittest.TestCase):
    def test_aprovado_no_congresso_de_comissoes_e_saida(self):
        self.assertTrue(
            remanescentes.evento_de_saida(
                "175ª Sessão Ordinária - Aprovado no congresso de comissões "
                "Comissão de Transportes e Comunicações, Comissão de Constituição "
                "Justiça e Redação, Comissão de Finanças Orçamento e Planejamento, "
                "o voto do relator Célia Leão, favorável"
            )
        )

    def test_aprovado_na_reuniao_conjunta_e_saida(self):
        self.assertTrue(
            remanescentes.evento_de_saida(
                "Aprovado na reunião conjunta das Comissões de Constituição, "
                "Justiça e Redação, de Meio Ambiente e Desenvolvimento "
                "Sustentável, e de Finanças, Orçamento e Planejamento, o voto "
                "da relatora Dra. Damaris Moura, favorável ao projeto de lei "
                "e à emenda nº1"
            )
        )

    def test_entrada_na_comissao_nao_e_saida(self):
        self.assertFalse(
            remanescentes.evento_de_saida(
                "Entrada na Comissão de Constituição, Justiça e Redação"
            )
        )


class TabelaTest(unittest.TestCase):
    def _linha(self, tipo, data, subtipo=""):
        return {
            "id_documento": f"{tipo}-{data}-{subtipo}",
            "tipo": tipo,
            "subtipo_pl": subtipo,
            "data_entrada_comissao": data,
        }

    def test_total_e_subtipos(self):
        linhas = [
            self._linha("PL", "2011-01-01", "PL - Outros"),
            self._linha("PL", "2025-02-02", "PL - Denominação"),
            self._linha("PR", "2024-03-03"),
        ]
        tabela = remanescentes.construir_tabela(linhas)
        por_rotulo = {l["rotulo"]: l for l in tabela}
        self.assertEqual(por_rotulo["PL"]["total"], 2)
        self.assertEqual(por_rotulo["Outros"]["total"], 1)
        self.assertEqual(por_rotulo["Denominação"]["total"], 1)
        self.assertEqual(por_rotulo["PR"]["total"], 1)
        self.assertEqual(por_rotulo["TOTAL"]["total"], 3)
        self.assertEqual(por_rotulo["PL"]["mais_antiga"], "2011")
        self.assertEqual(por_rotulo["TOTAL"]["mais_antiga"], "2011")

    def test_nc_c_por_tipo(self):
        linhas = [
            {
                "id_documento": "1",
                "tipo": "PL",
                "subtipo_pl": "PL - Outros",
                "data_entrada_comissao": "2020-01-01",
                "regime_nc_c": "C",
            },
            {
                "id_documento": "2",
                "tipo": "PL",
                "subtipo_pl": "PL - Outros",
                "data_entrada_comissao": "2021-01-01",
                "regime_nc_c": "NC",
            },
            {
                "id_documento": "3",
                "tipo": "PR",
                "data_entrada_comissao": "2022-01-01",
                "regime_nc_c": "NC",
            },
        ]
        por = {l["rotulo"]: l for l in remanescentes.construir_tabela(linhas)}
        self.assertEqual((por["PL"]["nc"], por["PL"]["c"], por["PL"]["total"]), (1, 1, 2))
        self.assertEqual((por["Outros"]["nc"], por["Outros"]["c"]), (1, 1))
        self.assertEqual((por["TOTAL"]["nc"], por["TOTAL"]["c"]), (2, 1))

    def test_totais(self):
        linhas = [
            self._linha("PL", "2011-01-01", "PL - Outros"),
            self._linha("PL", "2011-02-02", "PL - Outros"),
            self._linha("PR", "2024-03-03"),
        ]
        totais = remanescentes.calcular_totais(linhas)
        self.assertEqual(totais["remanescentes"], 3)
        self.assertEqual(totais["proposicoes"], 3)
        self.assertEqual(totais["tipos"], 2)
        self.assertEqual(totais["mais_antiga"], "2011")
        self.assertEqual(totais["por_ano_entrada"], {"2011": 2, "2024": 1})

    def test_inicio_do_ano(self):
        self.assertEqual(remanescentes.inicio_do_ano("2026"), "2026-01-01")


class DetalheHtmlTest(unittest.TestCase):
    def _historico(self):
        return {
            "1": [
                {"data": "2009-12-09", "texto": "Entrada na Comissão de Constituição"},
                {"data": "2010-10-20", "texto": "Anexado ao Projeto de lei 974/2009"},
                {"data": "2013-03-15", "texto": "Publicado Parecer nº 303/2013"},
            ]
        }

    def test_tramitacoes_mostra_ultima_e_todas_ao_expandir(self):
        html = remanescentes._tramitacoes_html(self._historico(), "1")
        self.assertIn("15/03/2013", html)
        self.assertIn("Publicado Parecer nº 303/2013", html)
        self.assertIn("Entrada na Comissão de Constituição", html)
        self.assertIn("Anexado ao Projeto de lei 974/2009", html)
        self.assertIn("Exibir menos", html)
        self.assertIn("<details", html)

    def test_tramitacoes_expandidas_em_ordem_decrescente(self):
        html = remanescentes._tramitacoes_html(self._historico(), "1")
        lista = html[html.index("<ol>") : html.index("</ol>")]
        pos_2013 = lista.index("15/03/2013")
        pos_2010 = lista.index("20/10/2010")
        pos_2009 = lista.index("09/12/2009")
        self.assertLess(pos_2013, pos_2010)
        self.assertLess(pos_2010, pos_2009)

    def test_tramitacoes_sem_historico(self):
        html = remanescentes._tramitacoes_html({}, "1")
        self.assertIn("Sem tramitação registrada", html)

    def test_tabela_detalhe_colunas_e_entrada(self):
        linhas = [
            {
                "id_documento": "1",
                "tipo": "PL",
                "numero_ano": "1264/2009",
                "subtipo_pl": "PL - Outros",
                "ementa": "Ementa X",
                "data_entrada_comissao": "2009-12-09",
                "anos_remanescentes": 17,
                "texto_entrada": "Entrada na CCJR",
            }
        ]
        html = remanescentes._tabela_detalhe(linhas, self._historico())
        self.assertIn("<th>Propositura</th><th>Ementa</th>", html)
        self.assertIn("<th>Entrada</th><th>Tramitações</th>", html)
        self.assertNotIn("<th>Tipo</th>", html)
        self.assertNotIn("Anos</th>", html)
        self.assertIn("PL 1264/2009", html)
        self.assertIn("09/12/2009 (17 anos)", html)
        self.assertIn("Ementa X", html)


if __name__ == "__main__":
    unittest.main()
