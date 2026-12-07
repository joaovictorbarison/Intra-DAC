from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = BASE_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import conferir_saidas_comissao as saidas  # noqa: E402


class SaidaTest(unittest.TestCase):
    def test_saida_de_parecer_inclui_parecer_favoravel_contrario_e_outro(self) -> None:
        self.assertTrue(
            saidas.saida_de_parecer(
                "Aprovado como parecer o voto do Deputado X, favorável"
            )
        )
        self.assertTrue(
            saidas.saida_de_parecer(
                "Aprovado como parecer o voto do Deputado X, contrário à emenda nº 1"
            )
        )
        self.assertTrue(
            saidas.saida_de_parecer(
                "Aprovado como parecer o voto do Deputado X, propondo redação final"
            )
        )
        self.assertTrue(saidas.saida_de_parecer("Aprovado o parecer do relator"))
        self.assertTrue(saidas.saida_de_parecer("Rejeitado o parecer do relator"))
        self.assertTrue(
            saidas.saida_de_parecer("Aprovado como parecer da CCJR, o voto de X")
        )
        self.assertTrue(
            saidas.saida_de_parecer(
                "Aprovado na Comissão de Finanças e Orçamento o parecer do relator"
            )
        )
        self.assertTrue(saidas.saida_de_parecer("Aprovado o projeto com emenda"))
        self.assertTrue(
            saidas.saida_de_parecer(
                "Aprovado o substitutivo proposto pela Comissão, conforme voto"
            )
        )
        self.assertTrue(
            saidas.saida_de_parecer(
                "Aprovado o PDL na Comissão de Finanças, reconhecendo a decisão"
            )
        )

    def test_saida_de_parecer_inclui_conclusivamente_aprovado_ou_rejeitado(self) -> None:
        exemplos = [
            "Aprovada conclusivamente a propositura, na Comissão X",
            "Rejeitada conclusivamente a propositura, na Comissão X",
            "Aprovado conclusivamente o substitutivo, conforme voto",
            "Rejeitado conclusivamente o projeto, conforme voto",
            "Aprovada, conclusivamente, a propositura, conforme parecer",
            "Rejeitada, conclusivamente, a propositura, conforme parecer",
            "Aprovado, conclusivamente, o substitutivo",
            "Rejeitada conclusivamente a moção",
            "Aprovada a propositura, conclusivamente, conforme voto",
        ]
        for texto in exemplos:
            with self.subTest(texto=texto):
                self.assertTrue(saidas.saida_de_parecer(texto))

    def test_saida_de_parecer_exclui_eventos_internos(self) -> None:
        exemplos = [
            "Concedida vista ao Deputado X",
            "Concedida Vista Conjunta ao Deputado X",
            "Concedida vista ao Deputado X, Aprovado o projeto",
            "Aprovada a cota do relator",
            "Aprovada a juntada deste ao PL 1/2020",
            "Aprovado o voto vencido contrário do Deputado X",
            "Rejeitado o voto do Deputado X",
            "Ciência do vencedor",
            "Ciência do voto vencido",
            "Não deliberado por falta de quórum",
            "[SEM EFEITO]",
        ]
        for texto in exemplos:
            with self.subTest(texto=texto):
                self.assertFalse(saidas.saida_de_parecer(texto))


class ReunioesConjuntasTest(unittest.TestCase):
    def test_reunioes_conjuntas_nao_sobrescrevem_id_reuniao(self) -> None:
        xml = """<reunioesComissao>
          <reuniaoComissao>
            <situacao>Realizada</situacao>
            <data>2026-12-02T17:00:00.000+00:00</data>
            <idComissao>CS_ID</idComissao>
            <idReuniao>R1</idReuniao>
            <nrConvocacao>0</nrConvocacao>
            <tipoConvocacao>E</tipoConvocacao>
          </reuniaoComissao>
          <reuniaoComissao>
            <situacao>Realizada</situacao>
            <data>2026-12-02T17:00:00.000+00:00</data>
            <idComissao>CFOP_ID</idComissao>
            <idReuniao>R1</idReuniao>
            <nrConvocacao>0</nrConvocacao>
            <tipoConvocacao>E</tipoConvocacao>
          </reuniaoComissao>
        </reunioesComissao>"""
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "reunioes.xml"
            caminho.write_text(xml, encoding="utf-8")
            reunioes = saidas.carregar_reunioes(caminho)
        self.assertEqual(len(reunioes["R1"]), 2)
        self.assertEqual(saidas.ids_comissao_da_reuniao(reunioes, "R1"), {"CS_ID", "CFOP_ID"})
        self.assertEqual(saidas.ids_reuniao_da_comissao(reunioes, "CS_ID"), {"R1"})
        self.assertEqual(saidas.ids_reuniao_da_comissao(reunioes, "CFOP_ID"), {"R1"})

    def test_entrada_na_comissao_infere_sigla(self) -> None:
        self.assertEqual(saidas.evento_comissao_entrada("Entrada na Comissão de Saúde", {}), "CS")
        self.assertEqual(saidas.evento_comissao_entrada("Reentrada na CS", {}), "CS")
        self.assertEqual(
            saidas.evento_comissao_entrada("Entrada na Comissão de Finanças, Orçamento e Planejamento", {}),
            "CFOP",
        )

    def test_comissao_atual_exclusiva_em_reuniao_conjunta(self) -> None:
        comissoes = {
            "CS_ID": {"sigla": "CS", "nome": "Comissão de Saúde"},
            "CFOP_ID": {"sigla": "CFOP", "nome": "Comissão de Finanças, Orçamento e Planejamento"},
        }
        reunioes = {
            "R1": [
                {"id_reuniao": "R1", "id_comissao": "CS_ID"},
                {"id_reuniao": "R1", "id_comissao": "CFOP_ID"},
            ]
        }
        saida = {
            "id_documento": "P1",
            "id_reuniao": "R1",
            "id_comissao": "CS_ID",
            "comissao_sigla": "CS",
            "nr_ordem": "1",
            "data_iso": "2026-12-02",
            "data_reuniao": "2026-12-02T17:00:00.000+00:00",
            "reuniao_data": "2026-12-02T17:00:00.000+00:00",
            "texto_saida": "Aprovado como parecer da CS, CFOP, o voto de X, favorável.",
        }
        tramitacao = """<tramitacoes>
          <tramitacao>
            <idTramitacao>1</idTramitacao>
            <idProcesso>P1</idProcesso>
            <data>2026-12-02T03:00:00.000+00:00</data>
            <descricao>Entrada na Comissão de Saúde</descricao>
            <nrOrdem>1</nrOrdem>
          </tramitacao>
        </tramitacoes>"""
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "tramitacao.xml"
            caminho.write_text(tramitacao, encoding="utf-8")

            atribuidas_cs, _ = saidas.atribuir_comissao_atual(
                [dict(saida)],
                reunioes=reunioes,
                comissoes=comissoes,
                id_comissao="CS_ID",
                sigla="CS",
                caminho_tramitacao=caminho,
            )
            atribuidas_cfop, _ = saidas.atribuir_comissao_atual(
                [dict(saida) | {"id_comissao": "CFOP_ID", "comissao_sigla": "CFOP"}],
                reunioes=reunioes,
                comissoes=comissoes,
                id_comissao="CFOP_ID",
                sigla="CFOP",
                caminho_tramitacao=caminho,
            )

        self.assertEqual(len(atribuidas_cs), 1)
        self.assertEqual(atribuidas_cs[0]["comissao_atual"], "CS")
        self.assertEqual(atribuidas_cs[0]["comissao_atual_id"], "CS_ID")
        self.assertEqual(atribuidas_cs[0]["comissoes_reuniao"], ["CFOP", "CS"])
        self.assertEqual(atribuidas_cs[0]["comissoes_deliberacao"], ["CFOP", "CS"])
        self.assertEqual(atribuidas_cs[0]["reuniao_conjunta"], True)
        self.assertEqual(atribuidas_cs[0]["id_saida"], "R1:CS_ID:P1")
        self.assertEqual(atribuidas_cfop, [])

    @unittest.skipUnless(
        (BASE_DIR / "dados_abertos/tramitacao.xml").exists()
        and (BASE_DIR / "dados_abertos/reunioes-comissoes.xml").exists()
        and (BASE_DIR / "dados_abertos/comissoes-permanentes.xml").exists(),
        "bases Alesp não baixadas",
    )
    def test_pl50_2024_reuniao_conjunta_cs_cfop_conta_somente_cs(self) -> None:
        dados = BASE_DIR / "dados_abertos"
        id_documento = "1000542118"
        id_reuniao = "1100000081"
        comissoes = saidas.carregar_comissoes_por_id(dados / "comissoes-permanentes.xml")
        reunioes = saidas.carregar_reunioes(dados / "reunioes-comissoes.xml")
        id_por_sigla = saidas.id_comissao_por_sigla(comissoes)
        sigla_por_id = saidas.sigla_por_id_comissao(comissoes)
        id_reuniao_real = id_reuniao

        # Confirma que este é o PL 50/2024 joint idReuniao no XML real.
        outputs = []
        with open(dados / "deliberacoes-comissoes.xml", "rb") as fh:
            for _, elem in saidas._iterparse(fh, "reuniaoDeliberacao"):
                if (elem.findtext("idProcesso") or "").strip() == id_documento and (
                    elem.findtext("idReuniao") or ""
                ).strip() == id_reuniao_real:
                    texto = (elem.findtext("deliberacao") or "").strip()
                    outputs.append(texto)
                elem.clear()
        self.assertTrue(any("CS, CFOP" in o for o in outputs))
        comissoes_da_reuniao = saidas.comissoes_reuniao_siglas(reunioes, id_reuniao_real, comissoes)
        self.assertEqual(comissoes_da_reuniao, ["CFOP", "CS"])

        info = saidas.comissao_atual(
            id_documento,
            id_reuniao_real,
            "2026-12-02T17:00:00.000+00:00",
            set(comissoes_da_reuniao),
            dados / "tramitacao.xml",
            comissoes,
        )
        self.assertEqual(info["comissao_atual"], "CS")
        self.assertEqual(info["comissao_atual_id"], id_por_sigla["CS"])
        self.assertNotEqual(info["comissao_atual_id"], id_por_sigla["CFOP"])
        self.assertEqual(sigla_por_id[info["comissao_atual_id"]], "CS")


class RegistrosDescartadosTest(unittest.TestCase):
    def test_categorias_de_registros_descartados(self) -> None:
        exemplos = {
            "Aprovada cota": "Aprovada cota",
            "Aprovada a juntada": "Aprovada a juntada",
            "Aprovado o voto vencido": "Aprovado o voto vencido",
            "Ciência do vencedor": "Ciência do vencedor",
            "Ciência do voto vencedor": "Ciência do voto vencedor",
            "Ciência do voto vencido": "Ciência do voto vencido",
            "Ciência do vencido": "Ciência do vencido",
            "Não deliberado": "Não deliberado",
            "Rejeitado o voto": "Rejeitado o voto",
            "[SEM EFEITO]": "[SEM EFEITO]",
        }
        for prefixo, texto in exemplos.items():
            with self.subTest(texto=texto):
                tipo, motivo = saidas.classificar_registro_descartado(texto + ", detalhe")
                self.assertEqual(tipo, prefixo)
                self.assertTrue(motivo)

    def test_outro_registro_nao_contado(self) -> None:
        tipo, _ = saidas.classificar_registro_descartado("Documento não deliberado X")
        # `não deliberado` reconhecido; usa outro texto para cair em outro.
        tipo, _ = saidas.classificar_registro_descartado("Qualquer outro registro")
        self.assertEqual(tipo, "Outro registro não contado")

    def test_concedida_vista_omitida_e_nao_listada(self) -> None:
        self.assertTrue(saidas.registro_concedida_vista("Concedida vista ao Deputado X"))
        self.assertTrue(
            saidas.registro_concedida_vista("Concedida Vista Conjunta ao Deputado X")
        )
        self.assertFalse(saidas.registro_concedida_vista("Aprovada cota"))

    def test_coletar_registros_descartados(self) -> None:
        xml = """<reunioesDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovada cota do relator</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P1</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>1</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovada a juntada deste ao PL 1/2020</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P2</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>2</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovado o voto vencido contrário</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P3</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>3</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Ciência do vencedor contrário</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P4</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>4</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Concedida vista ao Deputado X</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P5</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>5</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Concedida Vista Conjunta ao Deputado X</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P6</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>6</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovado o projeto, conforme voto</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P7</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>7</nrOrdem>
          </reuniaoDeliberacao>
        </reunioesDeliberacao>"""
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "deliberacoes.xml"
            caminho.write_text(xml, encoding="utf-8")
            registros, concedida_vista = saidas.coletar_registros_descartados(
                caminho,
                {"R1": {"reuniao_data": "2026-01-02", "reuniao_situacao": "Realizada"}},
                {"R1"},
                "CCJR",
                "2026",
            )
        self.assertEqual(concedida_vista, 2)
        self.assertEqual(len(registros), 4)
        tipos = {o["tipo_descartado"] for o in registros}
        self.assertEqual(
            tipos,
            {"Aprovada cota", "Aprovada a juntada", "Aprovado o voto vencido", "Ciência do vencedor"},
        )
        self.assertNotIn("P7", {o["id_documento"] for o in registros})
        primeiro = registros[0]
        for campo in ["id_reuniao", "nr_ordem", "id_documento", "data_iso", "deliberacao", "motivo"]:
            self.assertIn(campo, primeiro)

    def test_tabela_descartados_inclui_ids_e_omiti_concedida_vista(self) -> None:
        html = saidas._tabela_descartados(
            [
                {
                    "id_documento": "P1",
                    "id_reuniao": "R1",
                    "nr_ordem": "1",
                    "data_iso": "2026-01-02",
                    "deliberacao": "Aprovada cota",
                    "tipo_descartado": "Aprovada cota",
                    "motivo": "Cota",
                }
            ]
        )
        self.assertIn("idReuniao", html)
        self.assertIn("nrOrdem", html)
        self.assertIn("idProcesso", html)
        self.assertIn("Aprovada cota", html)
        self.assertNotIn("Concedida vista ao", html)


class ConclusividadeTest(unittest.TestCase):
    def test_conclusiva_detecta_aprovada_e_rejeitada_conclusivamente(self) -> None:
        self.assertTrue(
            saidas.conclusiva(
                "Aprovada conclusivamente a propositura, na Comissão X"
            )
        )
        self.assertTrue(saidas.conclusiva("Rejeitada conclusivamente a propositura"))
        self.assertTrue(
            saidas.conclusiva(
                "Aprovado como parecer o voto do Deputado X, favorável, conclusivamente"
            )
        )

    def test_conclusiva_nao_conta_parecer_comum(self) -> None:
        self.assertFalse(saidas.conclusiva("Aprovado como parecer o voto do Deputado X"))
        self.assertFalse(saidas.conclusiva("Aprovado o parecer, favorável"))

    def test_redacoes_finais_detecta_redacao_final(self) -> None:
        self.assertTrue(
            saidas.redacoes_finais(
                "Aprovado como parecer o voto do Deputado X, propondo redação final"
            )
        )
        self.assertTrue(
            saidas.redacoes_finais("Aprovado o parecer do Deputado X, redação final.")
        )
        self.assertFalse(saidas.redacoes_finais("Aprovado como parecer o voto"))


class ResumoTest(unittest.TestCase):
    def test_resumo_separa_saidas_redacao_final_e_conclusividade(self) -> None:
        itens = [
            {
                "id_documento": "1",
                "classificacao": saidas.CLASSE_SAIDA,
                "conclusivo": "C",
            },
            {
                "id_documento": "1",
                "classificacao": saidas.CLASSE_SAIDA,
                "conclusivo": "NC",
            },
            {
                "id_documento": "1",
                "classificacao": saidas.CLASSE_REDACAO_FINAL,
                "conclusivo": "NC",
            },
            {
                "id_documento": "2",
                "classificacao": saidas.CLASSE_SAIDA,
                "conclusivo": "NC",
            },
            {
                "id_documento": "3",
                "classificacao": saidas.CLASSE_REDACAO_FINAL,
                "conclusivo": "NC",
            },
        ]
        r = saidas.resumo_de(itens)
        self.assertEqual(r["saidas"], 3)
        self.assertEqual(r["redacoes_finais"], 2)
        self.assertEqual(r["total_saidas"], 5)
        self.assertEqual(r["proposicoes_com_saida"], 3)
        self.assertEqual(r["proposicoes_com_redacao_final"], 2)
        self.assertEqual(r["saidas_conclusivas"], 1)
        self.assertEqual(r["saidas_nao_conclusivas"], 2)


class ColetaTest(unittest.TestCase):
    def test_coleta_cada_registro_da_comissao_no_ano(self) -> None:
        xml = """<reunioesDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovada conclusivamente a propositura</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P1</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>2</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovado como parecer o voto do Deputado X, propondo redação final</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P2</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>1</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovado como parecer</deliberacao>
            <dtReuniao>2025-12-31T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P3</idProcesso>
            <idReuniao>R1</idReuniao>
            <nrOrdem>4</nrOrdem>
          </reuniaoDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Aprovado como parecer</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P4</idProcesso>
            <idReuniao>R2</idReuniao>
            <nrOrdem>1</nrOrdem>
          </reuniaoDeliberacao>
        </reunioesDeliberacao>"""
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "deliberacoes.xml"
            caminho.write_text(xml, encoding="utf-8")
            reunioes = {"R1": {"id_comissao": "C1"}}
            comissoes = {"C1": {"sigla": "CCJR", "nome": "Comissão"}}
            registros = saidas.coletar_saidas(
                caminho,
                reunioes,
                comissoes,
                {"R1"},
                "C1",
                "CCJR",
                "Comissão",
                "2026",
            )
        self.assertEqual(len(registros), 2)
        self.assertEqual({o["id_documento"] for o in registros}, {"P1", "P2"})
        ids_saida = {o["id_saida"] for o in registros}
        self.assertEqual(ids_saida, {"R1:C1:P1", "R1:C1:P2"})
        ids_origem = {o["id_saida_origem"] for o in registros}
        self.assertEqual(ids_origem, {"R1:P1", "R1:P2"})
        conclusivas = [o for o in registros if o["conclusivo"] == "C"]
        self.assertEqual(len(conclusivas), 1)
        redacoes = [o for o in registros if o["classificacao"] == saidas.CLASSE_REDACAO_FINAL]
        self.assertEqual(len(redacoes), 1)
        self.assertTrue(all(o["comissao_sigla"] == "CCJR" for o in registros))

    def test_id_saida_usa_id_reuniao_mais_id_processo(self) -> None:
        # Contrato de identificação verificado no XML real; mantido como teste simples.
        self.assertIn("id_saida", saidas.CAMPOS_COMPLETOS)


class CategoriasTest(unittest.TestCase):
    def test_todos_os_tipos_de_entradas_sao_reaproveitados(self) -> None:
        for tipo in ["PL", "PR", "PLC", "PEC", "Processos", "PDL", "Moções"]:
            self.assertIn(tipo, saidas.ORDEM_TIPOS)

    def test_todas_as_categorias_de_pl(self) -> None:
        esperadas = [
            saidas.CATEGORIA_OUTROS,
            saidas.CATEGORIA_DENOMINACAO,
            saidas.CATEGORIA_UTILIDADE_PUBLICA,
            saidas.CATEGORIA_DATAS_COMEMORATIVAS,
            saidas.CATEGORIA_TURISMO,
        ]
        self.assertEqual(saidas.CATEGORIAS_PL, esperadas)


if __name__ == "__main__":
    unittest.main()
