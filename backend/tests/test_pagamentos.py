import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import date, datetime, timedelta
from threading import Barrier
from types import SimpleNamespace
from uuid import uuid4

import psycopg2
import pytest
from fastapi import HTTPException
from psycopg2 import sql

from pagamentos import desfazer, registrar


def _nova_conta(client, headers, fornecedor):
    resposta = client.post("/boletos/", headers=headers, json={
        "fornecedor": fornecedor, "valor": 50, "vencimento": "2026-11-15",
        "categoria": "Peças", "codigo_barras": "",
    })
    assert resposta.status_code == 200
    return resposta.json()["id"]


def test_lote_e_desfazer_preservam_metadados_e_rejeitam_lote_parcial(client, token_admin):
    headers = {"Authorization": f"Bearer {token_admin}"}
    primeiro = _nova_conta(client, headers, "Primeiro")
    segundo = _nova_conta(client, headers, "Segundo")
    terceiro = _nova_conta(client, headers, "Terceiro")
    excluido = _nova_conta(client, headers, "Excluído")
    assert client.delete(f"/boletos/{excluido}", headers=headers).status_code == 200
    dados = {"ids": [segundo, primeiro, primeiro], "metodo_pagamento": "Pix",
             "banco": "Itaú", "data_pagamento": "2026-01-01"}
    resposta = client.post("/boletos/pagar-lote", headers=headers, json=dados)
    assert resposta.status_code == 200
    assert resposta.json()["ids"] == [primeiro, segundo]
    assert resposta.json()["quantidade"] == 2
    for ids, status in (([terceiro, primeiro], 409), ([terceiro, excluido], 404), ([], 400)):
        assert client.post("/boletos/pagar-lote", headers=headers, json={**dados, "ids": ids}).status_code == status
    futura = (date.today() + timedelta(days=2)).isoformat()
    assert client.post("/boletos/pagar-lote", headers=headers, json={**dados, "ids": [terceiro], "data_pagamento": futura}).status_code == 422

    def contas():
        return {b["id"]: b for b in client.get("/boletos/", headers=headers).json()}

    boletos = contas()
    assert boletos[primeiro]["data_pagamento"].startswith("2026-01-01")
    assert (boletos[segundo]["banco"], boletos[segundo]["metodo_pagamento"]) == ("Itaú", "Pix")
    assert boletos[terceiro]["status"] == "Pendente"
    endpoint = f"/boletos/{primeiro}/desfazer-pagamento"
    assert client.patch(endpoint, headers=headers).status_code == 200
    assert client.patch(endpoint, headers=headers).status_code == 400
    boleto = contas()[primeiro]
    assert boleto["status"] == "Pendente"
    assert all(boleto[campo] is None for campo in ("data_pagamento", "banco", "metodo_pagamento", "pago_por"))


def test_transicoes_concorrentes_registram_uma_vez_e_sem_lote_parcial():
    schema = sql.Identifier(f"teste_pagamento_{uuid4().hex}")
    dsn = os.environ["DATABASE_URL"]

    def conectar():
        conexao = psycopg2.connect(dsn, options="-c lock_timeout=5000")
        with conexao.cursor() as cursor:
            cursor.execute(sql.SQL("SET search_path TO {}").format(schema))
        return conexao

    def competir(operacoes):
        barreira = Barrier(len(operacoes))

        def executar(operacao):
            barreira.wait(timeout=5)
            try:
                operacao()
            except HTTPException as erro:
                return erro.status_code
            return 200

        with ThreadPoolExecutor(max_workers=len(operacoes)) as executor:
            return list(executor.map(executar, operacoes))

    with closing(psycopg2.connect(dsn)) as controle:
        controle.autocommit = True
        with controle.cursor() as cursor:
            cursor.execute(sql.SQL("CREATE SCHEMA {}").format(schema))
        try:
            with closing(conectar()) as conexao, conexao, conexao.cursor() as cursor:
                cursor.execute("CREATE TABLE boletos (LIKE public.boletos INCLUDING DEFAULTS)")
                cursor.execute("""
                    INSERT INTO boletos (id, fornecedor, valor, vencimento, codigo_barras, categoria, status)
                    SELECT id, 'Oficina', 50, '2026-11-15', '', 'Peças', 'Pendente' FROM generate_series(1, 3) AS id
                """)
            dados = SimpleNamespace(data_pagamento=date(2026, 1, 1), metodo_pagamento="Pix", banco="Itaú")

            def pagar(ids):
                registrar(conectar, ids, dados, 7, datetime(2026, 1, 2))

            resultados = competir([lambda: pagar([1, 2]), lambda: pagar([2, 3])])
            assert sorted(resultados) == [200, 409]
            assert sorted(competir([lambda: desfazer(conectar, 2), lambda: desfazer(conectar, 2)])) == [200, 400]
            with closing(conectar()) as conexao, conexao.cursor() as cursor:
                cursor.execute("SELECT id, status FROM boletos ORDER BY id")
                assert cursor.fetchall() == (
                    [(1, "Pago"), (2, "Pendente"), (3, "Pendente")] if resultados[0] == 200
                    else [(1, "Pendente"), (2, "Pendente"), (3, "Pago")]
                )

            with closing(conectar()) as conexao, conexao, conexao.cursor() as cursor:
                cursor.execute("UPDATE boletos SET status = 'Pendente'")
                cursor.execute("ALTER TABLE boletos ADD CHECK (id <> 2 OR status = 'Pendente')")
            with pytest.raises(psycopg2.errors.CheckViolation):
                pagar([1, 2])
            with closing(conectar()) as conexao, conexao.cursor() as cursor:
                cursor.execute("SELECT status FROM boletos ORDER BY id")
                assert cursor.fetchall() == [("Pendente",)] * 3
        finally:
            with controle.cursor() as cursor:
                cursor.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(schema))
