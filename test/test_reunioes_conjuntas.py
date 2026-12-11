import csv
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import extrair_reunioes_conjuntas as reunioes  # noqa: E402


COMISSOES = {
    "CCJR": "Comissão de Constituição, Justiça e Redação",
    "CEC": "Comissão de Educação e Cultura",
    "CFOP": "Comissão de Finanças, Orçamento e Planejamento",
    "CSPAP": "Comissão de Segurança Pública e Assuntos Penitenciários",
    "CS": "Comissão de Saúde",
}


class MatcherTest(unittest.TestCase):
    def setUp(self):
        self.padroes = reunioes.montar_matcher(COMISSOES)

    def test_siglas_separadas_por_virgula(self):
        resultado = reunioes.analisar_aprovado(
            "Aprovado como parecer da CCJR, CEC, CFOP...", self.padroes
        )
        self.assertIsNotNone(resultado)
        forma, _trecho, comissoes = resultado
        self.assertEqual(forma, "Aprovado como parecer")
        self.assertEqual(comissoes, ["CCJR", "CEC", "CFOP"])

    def test_siglas_separadas_por_e(self):
        resultado = reunioes.analisar_aprovado(
            "Aprovado como parecer da CCJR e CFOP...", self.padroes
        )
        self.assertIsNotNone(resultado)
        _forma, _trecho, comissoes = resultado
        self.assertEqual(comissoes, ["CCJR", "CFOP"])

    def test_reuniao_conjunta_com_nomes_completos_curtos(self):
        resultado = reunioes.analisar_aprovado(
            "Aprovado na reunião conjunta das Comissões de Constituição, "
            "Justiça e Redação, de Segurança Pública e Assuntos "
            "Penitenciários, e de Finanças, Orçamento e Planejamento, "
            "o voto do relator...",
            self.padroes,
        )
        self.assertIsNotNone(resultado)
        forma, _trecho, comissoes = resultado
        self.assertEqual(forma, "Aprovado na reunião conjunta")
        self.assertEqual(comissoes, ["CCJR", "CSPAP", "CFOP"])

    def test_nome_comissao_de_e_nome_curto(self):
        resultado = reunioes.analisar_aprovado(
            "Aprovado como parecer da Comissão de Constituição, Justiça e "
            "Redação e da Comissão de Finanças, Orçamento e Planejamento, "
            "o voto do relator",
            self.padroes,
        )
        self.assertIsNotNone(resultado)
        _forma, _trecho, comissoes = resultado
        self.assertEqual(comissoes, ["CCJR", "CFOP"])

    def test_uma_comissao_nao_entra(self):
        self.assertIsNone(
            reunioes.analisar_aprovado(
                "Aprovado como parecer da CCJR, o voto do relator", self.padroes
            )
        )
        self.assertIsNone(
            reunioes.analisar_aprovado(
                "Aprovado na reunião conjunta da Comissão de Saúde, o voto...",
                self.padroes,
            )
        )

    def test_comissao_apos_o_voto_nao_conta(self):
        self.assertIsNone(
            reunioes.analisar_aprovado(
                "Aprovado como parecer da CCJR, o voto do relator, "
                "contrário ao substitutivo apresentado pela CFOP.",
                self.padroes,
            )
        )

    def test_texto_sem_comando_de_aprovado_nao_entra(self):
        self.assertIsNone(
            reunioes.analisar_aprovado(
                "Publicado o parecer da Reunião Conjunta das Comissões CCJR e CFOP",
                self.padroes,
            )
        )
        self.assertIsNone(
            reunioes.analisar_aprovado(
                "Concedida vista conjunta à CCJR e à CFOP", self.padroes
            )
        )

    def test_aliases_historicos(self):
        resultado = reunioes.analisar_aprovado(
            "Aprovado na reunião conjunta da CCJ e CSP, o parecer do relator",
            reunioes.montar_matcher({"CCJR": COMISSOES["CCJR"], "CSPAP": COMISSOES["CSPAP"]}),
        )
        self.assertIsNotNone(resultado)
        _forma, _trecho, comissoes = resultado
        self.assertEqual(comissoes, ["CCJR", "CSPAP"])

    def test_nao_conta_palavra_dentro_de_outra_comissao(self):
        resultado = reunioes.analisar_aprovado(
            "Aprovado como parecer da Comissão de Constituição, Justiça e "
            "Redação, o voto",
            self.padroes,
        )
        self.assertIsNone(resultado)


class ExtracaoTest(unittest.TestCase):
    def test_extrai_ano_todas_as_comissoes_metadados_e_ordena(self):
        xml = """<?xml version="1.0" encoding="UTF-8"?>
<tramitacoes>
  <tramitacao>
    <idTramitacao>20</idTramitacao>
    <idProcesso>100</idProcesso>
    <descricao>Aprovado como parecer da CCJR, CFOP, o voto do relator.</descricao>
    <data>2025-04-16T03:00:00.000+00:00</data>
    <nrOrdem>10</nrOrdem>
  </tramitacao>
  <tramitacao>
    <idTramitacao>10</idTramitacao>
    <idProcesso>99</idProcesso>
    <descricao>Aprovado na Reunião Conjunta das Comissões de Educação e Cultura e de Finanças, Orçamento e Planejamento, o voto.</descricao>
    <data>2025-04-15T03:00:00.000+00:00</data>
    <nrOrdem>3</nrOrdem>
  </tramitacao>
  <tramitacao>
    <idTramitacao>30</idTramitacao>
    <idProcesso>101</idProcesso>
    <descricao>Aprovado como parecer da CCJR, CFOP...</descricao>
    <data>2024-12-31T03:00:00.000+00:00</data>
    <nrOrdem>1</nrOrdem>
  </tramitacao>
  <tramitacao>
    <idTramitacao>40</idTramitacao>
    <idProcesso>102</idProcesso>
    <descricao>Aprovado como parecer da CCJR, o voto do relator.</descricao>
    <data>2025-01-10T03:00:00.000+00:00</data>
    <nrOrdem>1</nrOrdem>
  </tramitacao>
</tramitacoes>
"""
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "tramitacao.xml"
            caminho.write_text(xml, encoding="utf-8")
            registros = reunioes.registros_reunioes_conjuntas(
                ano=2025,
                caminho_tramitacao=caminho,
                comissoes=COMISSOES,
                proposituras={"100": ("PL", "123", "2024")},
                ementas={"100": "Ementa de teste"},
            )

        self.assertEqual(len(registros), 2)
        self.assertEqual([r["id_tramitacao"] for r in registros], ["10", "20"])
        self.assertEqual(registros[0]["comissoes"], ["CEC", "CFOP"])
        self.assertEqual(registros[1]["comissoes"], ["CCJR", "CFOP"])
        self.assertEqual(registros[1]["numero_ano"], "123/2024")
        self.assertEqual(registros[1]["tipo"], "PL")
        self.assertEqual(registros[1]["ementa"], "Ementa de teste")
        self.assertIn("https://www.al.sp.gov.br/processo/100", registros[1]["url_proposicao"])
        self.assertEqual(registros[1]["nr_comissoes"], 2)

    def test_gera_csv_json_e_html_sem_filtro_por_comissao(self):
        registros = [
            {
                "ano": 2025,
                "data": "16/04/2025",
                "data_iso": "2025-04-16",
                "id_processo": "100",
                "id_tramitacao": "20",
                "nr_ordem": "10",
                "forma": "Aprovado como parecer",
                "comissoes": ["CCJR", "CFOP"],
                "comissoes_nomes": [COMISSOES["CCJR"], COMISSOES["CFOP"]],
                "nr_comissoes": 2,
                "trecho_comissoes": "da ccjr cfop",
                "tipo": "PL",
                "numero_ano": "123/2024",
                "ementa": "Ementa",
                "texto": "Aprovado como parecer da CCJR, CFOP...",
                "url_proposicao": "https://www.al.sp.gov.br/processo/100",
            }
        ]
        relatorio = {
            "ano": 2025,
            "total": 1,
            "registros": registros,
            "arquivos": {"csv": "reunioes_conjuntas_2025.csv"},
            "gerado_em": "2025-12-11T00:00:00-03:00",
            "totais": {},
        }

        linhas = reunioes.registros_csv(registros)
        self.assertEqual(set(linhas[0]), set(reunioes.CAMPOS_CSV))
        self.assertEqual(linhas[0]["comissoes"], "CCJR, CFOP")
        self.assertIn("Comissão de Finanças, Orçamento e Planejamento", linhas[0]["comissoes_nomes"])

        html = reunioes.renderizar_html(relatorio)
        self.assertIn("Reuniões Conjuntas — 2025", html)
        self.assertIn("CCJR, CFOP", html)
        self.assertIn("Aprovado como parecer da CCJR, CFOP...", html)
        self.assertIn("Sem filtro por comissão", html)

        with tempfile.TemporaryDirectory() as tmp:
            indice = Path(tmp) / "reunioes_conjuntas.json"
            reunioes.atualizar_indice(indice, relatorio)
            dados = json.loads(indice.read_text(encoding="utf-8"))
            self.assertEqual(dados["titulo"], "Reuniões Conjuntas")
            self.assertEqual(dados["relatorios"][0]["ano"], 2025)

            # Reexecutar o mesmo ano substitui, não duplica.
            reunioes.atualizar_indice(indice, relatorio)
            dados = json.loads(indice.read_text(encoding="utf-8"))
            self.assertEqual(len(dados["relatorios"]), 1)

        # O helper também produz CSV com BOM/';', como os demais relatórios.
        with tempfile.TemporaryDirectory() as tmp:
            destino = Path(tmp) / "reunioes.csv"
            reunioes.gravar_csv(destino, reunioes.CAMPOS_CSV, linhas)
            with open(destino, encoding="utf-8-sig", newline="") as fh:
                lidas = list(csv.DictReader(fh, delimiter=";"))
            self.assertEqual(lidas[0]["comissoes"], "CCJR, CFOP")


if __name__ == "__main__":
    unittest.main()
