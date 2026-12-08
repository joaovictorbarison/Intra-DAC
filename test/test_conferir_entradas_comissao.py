from __future__ import annotations

import sys
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = BASE_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import conferir_entradas_comissao as entradas  # noqa: E402


class LinksAlespTest(unittest.TestCase):
    def test_tabela_entradas_linka_proposicao_no_portal_da_alesp(self) -> None:
        linha = {
            "id_documento": "1000548708",
            "tipo": "PL",
            "numero_ano": "270/2024",
            "tipo_processo": "",
            "data_iso": "2025-02-17",
            "texto_tramitacao": "Entrada na Comissão de Educação e Cultura",
            "motivo_conclusivo": "",
            "conclusivo": "NC",
            "classificacao": "Entrada",
        }
        html = entradas._tabela_entradas([linha], {})
        self.assertIn('href="https://www.al.sp.gov.br/processo/1000548708"', html)
        self.assertIn("PL 270/2024", html)


if __name__ == "__main__":
    unittest.main()
