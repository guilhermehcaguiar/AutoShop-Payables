from contextlib import contextmanager
from datetime import datetime

from fastapi import HTTPException


@contextmanager
def _transacao(conexao):
    try:
        with conexao.cursor() as cursor:
            yield cursor
        conexao.commit()
    except Exception:
        conexao.rollback()
        raise
    finally:
        conexao.close()


def _boletos_para_atualizar(cursor, ids):
    marcadores = ",".join(["%s"] * len(ids))
    cursor.execute(
        f"SELECT id, status FROM boletos WHERE id IN ({marcadores}) AND deletado_em IS NULL ORDER BY id FOR UPDATE",
        tuple(ids),
    )
    return cursor.fetchall(), marcadores


def registrar(conectar, ids, dados, usuario_id, agora):
    ids = sorted(set(ids))
    if not ids or any(boleto_id <= 0 for boleto_id in ids):
        raise HTTPException(400, "Selecione pelo menos um boleto válido")
    data = datetime.combine(dados.data_pagamento, datetime.min.time()) if dados.data_pagamento else agora.replace(tzinfo=None)
    with _transacao(conectar()) as cursor:
        encontrados, marcadores = _boletos_para_atualizar(cursor, ids)
        if len(encontrados) != len(ids):
            raise HTTPException(404, "Uma conta não está mais disponível. Atualize a lista antes de confirmar.")
        if any(status == "Pago" for _, status in encontrados):
            raise HTTPException(409, "Uma conta já foi paga. Atualize a lista antes de confirmar.")
        cursor.execute(f"""
            UPDATE boletos SET status = 'Pago',
                metodo_pagamento = COALESCE(%s, metodo_pagamento), banco = COALESCE(%s, banco),
                data_pagamento = %s, pago_por = %s
            WHERE id IN ({marcadores})
        """, (dados.metodo_pagamento, dados.banco, data, usuario_id, *ids))
    return ids, data


def desfazer(conectar, boleto_id):
    with _transacao(conectar()) as cursor:
        encontrados, _ = _boletos_para_atualizar(cursor, [boleto_id])
        if not encontrados:
            raise HTTPException(404, "Boleto não encontrado")
        if encontrados[0][1] != "Pago":
            raise HTTPException(400, "Apenas boletos com status 'Pago' podem ter o pagamento desfeito")
        cursor.execute("""
            UPDATE boletos SET status = 'Pendente', metodo_pagamento = NULL,
                banco = NULL, data_pagamento = NULL, pago_por = NULL
            WHERE id = %s
        """, (boleto_id,))
