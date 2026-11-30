from calendar import monthrange
from datetime import date, timedelta

from fastapi import HTTPException


def periodo(ano, mes, dia_inicio=None, dia_fim=None):
    """Intervalo de vencimentos com dia final inclusivo na entrada."""
    try:
        ultimo = monthrange(ano, mes)[1]
        inicio = date(ano, mes, dia_inicio if dia_inicio is not None else 1)
        fim = date(ano, mes, dia_fim if dia_fim is not None else ultimo)
        if inicio > fim:
            raise ValueError
        return inicio, fim + timedelta(days=1)
    except (ValueError, OverflowError):
        raise HTTPException(422, "Informe um mês e um intervalo de dias válidos.") from None


def _datas(intervalo):
    return tuple(dia.isoformat() for dia in intervalo)


def mensal(cursor, intervalo):
    cursor.execute("""
        SELECT COALESCE(SUM(valor) FILTER (WHERE status = 'Pago'), 0),
               COALESCE(SUM(valor) FILTER (WHERE status != 'Pago'), 0),
               COUNT(*)
        FROM boletos
        WHERE vencimento >= %s AND vencimento < %s AND deletado_em IS NULL
    """, _datas(intervalo))
    pago, pendente, quantidade = cursor.fetchone()
    return {"total_pago": pago, "total_pendente": pendente, "total_boletos": quantidade}


def agrupado(cursor, intervalo, grupo, status=None, ordenar_por_nome=False):
    coluna = {
        "fornecedor": "fornecedor",
        "categoria": "COALESCE(categoria, 'Sem categoria')",
    }[grupo]
    ordem = coluna if ordenar_por_nome else "SUM(valor) DESC"
    filtro = "AND status = %s" if status else ""
    parametros = (*_datas(intervalo), status) if status else _datas(intervalo)
    cursor.execute(f"""
        SELECT {coluna}, COALESCE(SUM(valor), 0), COUNT(*)
        FROM boletos
        WHERE vencimento >= %s AND vencimento < %s AND deletado_em IS NULL {filtro}
        GROUP BY {coluna} ORDER BY {ordem}
    """, parametros)
    return [{grupo: nome, "total": total, "quantidade": qtd} for nome, total, qtd in cursor.fetchall()]


def projecao(cursor, ano, mes, intervalo):
    inicio, fim = intervalo
    mes_inicio, proximo_mes = periodo(ano, mes)
    resultado = {}
    for indice, dia in enumerate((1, 8, 15, 22), start=1):
        semana_inicio = mes_inicio.replace(day=dia)
        semana_fim = semana_inicio + timedelta(days=7) if indice < 4 else proximo_mes
        recorte = max(inicio, semana_inicio), min(fim, semana_fim)
        if recorte[0] < recorte[1]:
            resultado[f"Semana {indice}"] = agrupado(cursor, recorte, "categoria", "Pendente", ordenar_por_nome=True)

    for indice in (2, 3):
        ano_extra, mes_extra = divmod(mes + indice - 2, 12)
        recorte = periodo(ano + ano_extra, mes_extra + 1)
        resultado[f"Mês {indice}"] = agrupado(cursor, recorte, "categoria", "Pendente", ordenar_por_nome=True)
    return resultado
