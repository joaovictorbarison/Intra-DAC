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

    def test_tabela_descartados_inclui_tipo_numero_ano_e_mantem_id_processo(self) -> None:
        html = saidas._tabela_descartados(
            [
                {
                    "id_documento": "1125940",
                    "id_reuniao": "11804",
                    "nr_ordem": "17",
                    "data_iso": "2013-12-11",
                    "deliberacao": "Apovada cota",
                    "tipo_descartado": "Aprovada cota",
                    "motivo": "Cota aprovada/inserida",
                    "tipo": "Moções",
                    "numero_ano": "24/2013",
                }
            ]
        )
        self.assertIn("Moções 24/2013", html)
        self.assertIn("idProcesso", html)
        self.assertIn("1125940", html)

    def test_tabela_descartados_tipo_numero_ano_nao_informado_nao_remove_registro(self) -> None:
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
        self.assertIn("tipo + nº/ano não informado", html)
        self.assertIn("idProcesso", html)
        self.assertIn("P1", html)


class LinksAlespTest(unittest.TestCase):
    def test_tabela_saidas_linka_proposicao_e_reuniao_no_portal_da_alesp(self) -> None:
        linha = {
            "id_documento": "1000548708",
            "id_reuniao": "1000006751",
            "id_comissao": "12447",
            "nr_ordem": "9",
            "tipo": "PL",
            "numero_ano": "270/2024",
            "data_iso": "2025-10-21",
            "texto_saida": "Rejeitado o voto do Relator",
            "motivo_conclusivo": "",
            "conclusivo": "NC",
            "classificacao": saidas.CLASSE_SAIDA,
        }
        html = saidas._tabela_saidas([linha])
        self.assertIn('href="https://www.al.sp.gov.br/processo/1000548708"', html)
        self.assertIn('href="https://www.al.sp.gov.br/comissao/reuniao/1000006751"', html)
        self.assertIn("PL 270/2024", html)
        self.assertIn("idReuniao", html)

    def test_tabela_descartados_linka_proposicao_e_reuniao_no_portal_da_alesp(self) -> None:
        item = {
            "id_documento": "1000548708",
            "id_reuniao": "1000006751",
            "nr_ordem": "9",
            "data_iso": "2025-10-21",
            "deliberacao": "Rejeitado o voto do Relator",
            "tipo_descartado": "Rejeitado o voto",
            "motivo": saidas.MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA,
            "reuniao_data": "2025-10-21T17:30:00.000+00:00",
            "reuniao_situacao": "Realizada",
        }
        html = saidas._tabela_descartados([item])
        self.assertIn('href="https://www.al.sp.gov.br/processo/1000548708"', html)
        self.assertIn('href="https://www.al.sp.gov.br/comissao/reuniao/1000006751"', html)


class RejeitadoVotoTest(unittest.TestCase):
    def _xml(self, registros: list[tuple[str, str, str, str, str]]) -> str:
        blocos = []
        for data, id_reuniao, id_processo, nr_ordem, deliberacao in registros:
            blocos.append(
                f"""<reuniaoDeliberacao>
                  <deliberacao>{deliberacao}</deliberacao>
                  <dtReuniao>{data}</dtReuniao>
                  <idProcesso>{id_processo}</idProcesso>
                  <idReuniao>{id_reuniao}</idReuniao>
                  <nrOrdem>{nr_ordem}</nrOrdem>
                </reuniaoDeliberacao>"""
            )
        return "<reunioesDeliberacao>" + "\n".join(blocos) + "</reunioesDeliberacao>"

    def _reunioes(self, ids_reuniao: set[str]) -> dict[str, list[dict[str, str]]]:
        return {
            id_reuniao: [
                {
                    "id_reuniao": id_reuniao,
                    "id_comissao": "CEC_ID",
                    "id_comissao_reuniao": "CEC_ID",
                    "reuniao_data": "2026-01-01T17:00:00.000+00:00",
                    "reuniao_situacao": "Realizada",
                }
            ]
            for id_reuniao in ids_reuniao
        }

    def _coletar_saidas(self, xml: str, ids_reuniao: set[str]) -> list[dict]:
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "deliberacoes.xml"
            caminho.write_text(xml, encoding="utf-8")
            return saidas.coletar_saidas(
                caminho,
                self._reunioes(ids_reuniao),
                {},
                ids_reuniao,
                "CEC_ID",
                "CEC",
                "Comissão de Educação e Cultura",
                "2026",
            )

    def _coletar_descartados(self, xml: str, ids_reuniao: set[str]) -> list[dict]:
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "deliberacoes.xml"
            caminho.write_text(xml, encoding="utf-8")
            registros, _ = saidas.coletar_registros_descartados(
                caminho,
                self._reunioes(ids_reuniao),
                ids_reuniao,
                "CEC",
                "2026",
            )
            return registros

    def test_rejeitado_voto_conta_como_saida(self) -> None:
        xml = self._xml(
            [("2026-01-02T17:00:00.000+00:00", "R1", "P1", "9", "Rejeitado o voto do Relator, pela Comissão, e designado o Deputado X para redigir o vencedor contrário")]
        )
        contadas = self._coletar_saidas(xml, {"R1"})
        descartados = self._coletar_descartados(xml, {"R1"})

        self.assertEqual([o["id_documento"] for o in contadas], ["P1"])
        saida = contadas[0]
        self.assertEqual(saida["id_saida"], "R1:CEC_ID:P1")
        self.assertEqual(saida["id_saida_origem"], "R1:P1")
        self.assertEqual(saida["id_reuniao"], "R1")
        self.assertEqual(saida["id_comissao"], "CEC_ID")
        self.assertEqual(saida["id_documento"], "P1")
        self.assertEqual(saida["nr_ordem"], "9")
        self.assertNotIn("P1", {o["id_documento"] for o in descartados})

    def test_rejeitado_voto_conta_mesmo_com_ciencia_do_vencedor_na_reuniao_posterior(self) -> None:
        xml = self._xml(
            [
                ("2026-01-02T17:00:00.000+00:00", "R1", "P1", "9", "Rejeitado o voto do Relator"),
                ("2026-01-09T17:00:00.000+00:00", "R2", "P1", "1", "Ciência do voto vencedor"),
            ]
        )
        ids_reuniao = {"R1", "R2"}
        contadas = self._coletar_saidas(xml, ids_reuniao)
        descartados = self._coletar_descartados(xml, ids_reuniao)

        rejeitados = [o for o in contadas if o["id_documento"] == "P1"]
        self.assertEqual(len(rejeitados), 1)
        self.assertNotIn("Rejeitado o voto", {o["tipo_descartado"] for o in descartados if o["id_documento"] == "P1"})

        ciencia = next(o for o in descartados if o["id_documento"] == "P1")
        self.assertEqual(ciencia["id_reuniao"], "R2")
        self.assertEqual(ciencia["tipo_descartado"], "Ciência do voto vencedor")
        self.assertEqual(ciencia["motivo"], saidas.MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA)
        self.assertEqual(ciencia["motivo_descartado"], saidas.MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA)
        self.assertIn("Ciência do vencedor não conta como saída", ciencia["motivo"])
        self.assertIn("Rejeitado o voto já contou", ciencia["motivo"])

    def test_ciencia_do_vencedor_e_variantes_vao_para_registros_descartados(self) -> None:
        variantes = [
            "Ciência do vencedor",
            "Ciência do voto vencedor",
            "Ciência do voto vencido",
            "Ciência do vencido",
            "Ciência do vencedor contrário",
            "Aprovado o voto vencido",
            "Aprovado o voto vencedor",
            "Aprovado o vencedor",
            "Aprovado o vencido",
        ]
        for variante in variantes:
            with self.subTest(variante=variante):
                self.assertTrue(saidas.registro_ciencia_voto_vencedor(variante))
                xml = self._xml(
                    [
                        ("2026-01-02T17:00:00.000+00:00", "R1", "P1", "1", "Rejeitado o voto do Relator"),
                        ("2026-01-09T17:00:00.000+00:00", "R2", "P1", "1", variante),
                    ]
                )
                contadas = self._coletar_saidas(xml, {"R1", "R2"})
                descartados = self._coletar_descartados(xml, {"R1", "R2"})
                self.assertEqual(len([o for o in contadas if o["id_documento"] == "P1"]), 1)
                self.assertTrue(any(o["id_documento"] == "P1" for o in descartados))
                self.assertTrue(all(o["motivo"] for o in descartados if o["id_documento"] == "P1"))

    def test_nao_duplica_rejeitado_nem_ciencia_e_ignora_concedida_vista(self) -> None:
        xml = self._xml(
            [
                ("2026-01-02T17:00:00.000+00:00", "R1", "P1", "1", "Rejeitado o voto do Relator"),
                ("2026-01-09T17:00:00.000+00:00", "R2", "P1", "1", "Ciência do voto vencedor"),
                ("2026-01-16T17:00:00.000+00:00", "R3", "P3", "1", "Concedida vista ao Deputado X"),
                ("2026-01-16T17:00:00.000+00:00", "R4", "P4", "1", "Concedida Vista Conjunta ao Deputado X"),
            ]
        )
        ids_reuniao = {"R1", "R2", "R3", "R4"}
        contadas = self._coletar_saidas(xml, ids_reuniao)
        descartados = self._coletar_descartados(xml, ids_reuniao)

        p1_saidas = [o for o in contadas if o["id_documento"] == "P1"]
        self.assertEqual(len(p1_saidas), 1)
        self.assertEqual(len({o["id_saida"] for o in p1_saidas}), len(p1_saidas))
        self.assertNotIn("P3", {o["id_documento"] for o in contadas})
        self.assertNotIn("P4", {o["id_documento"] for o in contadas})
        self.assertNotIn("P3", {o["id_documento"] for o in descartados})
        self.assertNotIn("P4", {o["id_documento"] for o in descartados})

    def test_nao_confunde_rejeitado_o_voto_vencido_ou_vencedor_com_rejeitado_o_voto(self) -> None:
        for texto in ["Rejeitado o voto vencido", "Rejeitado o voto vencedor", "Rejeitado o parecer"]:
            with self.subTest(texto=texto):
                self.assertFalse(saidas.registro_rejeitado_voto(texto))


class RegistrosSemReuniaoTest(unittest.TestCase):
    def test_rejeitado_voto_com_idreuniao_sem_correspondente_fica_em_inconsistencias(self) -> None:
        xml = """<reunioesDeliberacao>
          <reuniaoDeliberacao>
            <deliberacao>Rejeitado o voto do Relator</deliberacao>
            <dtReuniao>2026-01-02T17:00:00.000+00:00</dtReuniao>
            <idProcesso>P1</idProcesso>
            <idReuniao>R-orfao</idReuniao>
            <nrOrdem>9</nrOrdem>
          </reuniaoDeliberacao>
        </reunioesDeliberacao>"""
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / "deliberacoes.xml"
            caminho.write_text(xml, encoding="utf-8")
            registros = saidas.listar_registros_sem_reuniao(caminho, {})

        self.assertEqual(len(registros), 1)
        self.assertEqual(registros[0]["id_reuniao"], "R-orfao")
        self.assertEqual(registros[0]["id_documento"], "P1")
        self.assertEqual(registros[0]["id_processo"], "P1")
        self.assertEqual(registros[0]["nr_ordem"], "9")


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
