#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Baixa as bases XML do Portal de Dados Abertos da ALESP.

Uso:
    python scripts/baixar_dados_abertos.py
    python scripts/baixar_dados_abertos.py --only proposituras,tramitacao
    python scripts/baixar_dados_abertos.py --force

Os arquivos sao gravados em dados_abertos/ e, caso o servidor entregue um
ZIP, o conteudo e extraido automaticamente.

Fontes: proposituras, tramitacao, comissoes, deliberacoes, reunioes,
palavras_chave e palavras_chave_processo (as duas ultimas sao os indexadores
usados no detalhamento dos PLs).
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import time
import zipfile
from datetime import datetime
from pathlib import Path

try:
    import requests
except ImportError:  # pragma: no cover
    sys.exit("Dependencia ausente. Rode: python -m pip install requests")

BASE_URL = "https://www3.al.sp.gov.br/repositorio/dados-abertos/output/xml"

# chave -> (nome do arquivo remoto, descricao)
FONTES = {
    "proposituras": ("proposituras.xml", "Proposituras"),
    "tramitacao": ("tramitacao.xml", "Tramitacoes (base historica completa)"),
    "comissoes": ("comissoes-permanentes.xml", "Comissoes Permanentes, CPIs e CEIs"),
    "deliberacoes": (
        "deliberacoes-comissoes.xml",
        "Deliberacoes das comissoes (saidas)",
    ),
    "reunioes": ("reunioes-comissoes.xml", "Reunioes das comissoes"),
    "palavras_chave": ("palavras-chave.xml", "Palavras-chave (indexacao)"),
    "palavras_chave_processo": (
        "palavras-chave-processo.xml",
        "Palavras-chave por processo (indexacao)",
    ),
}

DESTINO = Path(__file__).resolve().parent.parent / "dados_abertos"
META_DOWNLOAD = DESTINO / "download_meta.json"
CHUNK = 1024 * 1024  # 1 MiB
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"


def _registrar_download(
    nome_remoto: str, url: str, tamanho: int, last_modified: str
) -> None:
    """Guarda quando cada base foi obtida (exibido na intranet)."""
    meta: dict = {}
    if META_DOWNLOAD.exists():
        try:
            meta = json.loads(META_DOWNLOAD.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            meta = {}
    if not isinstance(meta, dict):
        meta = {}
    meta[nome_remoto] = {
        "url": url,
        "obtido_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "last_modified": last_modified,
        "tamanho": tamanho,
    }
    temporario = META_DOWNLOAD.with_suffix(".tmp")
    temporario.write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    temporario.replace(META_DOWNLOAD)


def _fmt_bytes(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024 or unit == "TB":
            return f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} TB"


def _fmt_tempo(segundos: float) -> str:
    segundos = int(max(0, segundos))
    h, resto = divmod(segundos, 3600)
    m, s = divmod(resto, 60)
    if h:
        return f"{h:02d}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def _barra(baixado: int, total: int | None, inicio: float) -> str:
    decorrido = max(time.time() - inicio, 0.001)
    velocidade = baixado / decorrido
    if total:
        pct = min(100.0, baixado * 100.0 / total)
        largura = 30
        cheio = int(largura * pct / 100)
        barra = "#" * cheio + "-" * (largura - cheio)
        eta = (total - baixado) / velocidade if velocidade > 0 else 0
        return (
            f"[{barra}] {pct:5.1f}%  {_fmt_bytes(baixado)}/{_fmt_bytes(total)}"
            f"  {_fmt_bytes(velocidade)}/s  ETA {_fmt_tempo(eta)}"
        )
    return f"{_fmt_bytes(baixado)}  {_fmt_bytes(velocidade)}/s"


def _extrair_zip(caminho_zip: Path, destino: Path) -> list[Path]:
    extraidos: list[Path] = []
    with zipfile.ZipFile(caminho_zip) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            # protege contra path traversal
            alvo = (destino / info.filename).resolve()
            if not str(alvo).startswith(str(destino.resolve())):
                print(f"  ! ignorando entrada suspeita no zip: {info.filename}")
                continue
            alvo.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(alvo, "wb") as dst:
                shutil.copyfileobj(src, dst)
            extraidos.append(alvo)
            print(f"  + extraido: {alvo.name} ({_fmt_bytes(alvo.stat().st_size)})")
    return extraidos


def baixar(chave: str, forcar: bool = False) -> Path | None:
    nome_remoto, descricao = FONTES[chave]
    url = f"{BASE_URL}/{nome_remoto}"
    destino = DESTINO / nome_remoto
    parcial = destino.with_suffix(destino.suffix + ".part")

    print(f"\n=== {descricao} ===")
    print(f"URL: {url}")

    with requests.get(url, stream=True, headers={"User-Agent": UA}, timeout=60) as resp:
        resp.raise_for_status()
        total = int(resp.headers.get("Content-Length") or 0) or None
        tipo = (resp.headers.get("Content-Type") or "").lower()
        last_modified = resp.headers.get("Last-Modified") or ""

        if destino.exists() and not forcar:
            tamanho_local = destino.stat().st_size
            if total and tamanho_local == total:
                print(f"  ja existe e esta completo ({_fmt_bytes(tamanho_local)}), pulando.")
                return destino
            if not total:
                print(f"  ja existe ({_fmt_bytes(tamanho_local)}), pulando (use --force para refazer).")
                return destino

        # retomada simples
        baixado = 0
        modo = "wb"
        if parcial.exists() and not forcar and total:
            baixado = parcial.stat().st_size
            if 0 < baixado < total:
                modo = "ab"
                print(f"  retomando de {_fmt_bytes(baixado)}...")
                resp.close()
                headers = {"User-Agent": UA, "Range": f"bytes={baixado}-"}
                resp = requests.get(url, stream=True, headers=headers, timeout=60)
                resp.raise_for_status()
                if resp.status_code != 206:
                    baixado, modo = 0, "wb"
            else:
                baixado, modo = 0, "wb"

        inicio = time.time()
        ultimo_print = 0.0
        try:
            with open(parcial, modo) as fh:
                for pedaco in resp.iter_content(chunk_size=CHUNK):
                    if not pedaco:
                        continue
                    fh.write(pedaco)
                    baixado += len(pedaco)
                    agora = time.time()
                    if agora - ultimo_print >= 0.3 or (total and baixado >= total):
                        linha = _barra(baixado, total, inicio)
                        sys.stdout.write("\r  " + linha)
                        sys.stdout.flush()
                        ultimo_print = agora
        finally:
            resp.close()
        sys.stdout.write("\r  " + _barra(baixado, total, inicio) + "\n")
        sys.stdout.flush()

    if total and baixado < total:
        print(f"  ! download incompleto ({_fmt_bytes(baixado)} de {_fmt_bytes(total)}). Rode de novo para retomar.")
        return None

    parcial.replace(destino)
    _registrar_download(nome_remoto, url, destino.stat().st_size, last_modified)

    # descompacta automaticamente se for zip
    if destino.suffix.lower() == ".zip" or "zip" in tipo:
        print(f"  arquivo ZIP detectado, extraindo em {DESTINO}...")
        extraidos = _extrair_zip(destino, DESTINO)
        destino.unlink()
        return extraidos[0] if extraidos else None

    print(f"  concluido: {destino} ({_fmt_bytes(destino.stat().st_size)})")
    return destino


def main() -> int:
    parser = argparse.ArgumentParser(description="Baixa os XMLs do Portal de Dados Abertos da ALESP.")
    parser.add_argument(
        "--only",
        default=",".join(FONTES),
        help=f"lista separada por virgula: {', '.join(FONTES)} (padrao: todos)",
    )
    parser.add_argument("--force", action="store_true", help="refaz o download mesmo se o arquivo existir")
    args = parser.parse_args()

    escolhidas = [c.strip() for c in args.only.split(",") if c.strip()]
    invalidas = [c for c in escolhidas if c not in FONTES]
    if invalidas:
        print(f"Opcoes invalidas: {invalidas}. Use: {', '.join(FONTES)}")
        return 2

    DESTINO.mkdir(parents=True, exist_ok=True)
    inicio = time.time()
    for chave in escolhidas:
        try:
            baixar(chave, forcar=args.force)
        except requests.RequestException as exc:
            print(f"  ERRO ao baixar {chave}: {exc}")
    print(f"\nTempo total: {_fmt_tempo(time.time() - inicio)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
