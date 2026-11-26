from contextlib import contextmanager

from fastapi import HTTPException
from pydantic import BaseModel, field_validator


CATALOGO = """
    SELECT nome FROM categorias_boletos
    UNION SELECT categoria FROM boletos
    UNION SELECT categoria FROM boletos_arquivados
    UNION SELECT categoria FROM modelos_recorrentes
    UNION SELECT categoria FROM metas_categorias
"""


def validar_nome(nome):
    nome = nome.strip()
    if not nome or len(nome) > 255:
        raise ValueError("Informe um nome de categoria com até 255 caracteres.")
    return nome


class CategoriaBoleto(BaseModel):
    nome: str

    _validar = field_validator("nome")(validar_nome)


class AlterarCategoria(BaseModel):
    nome_antigo: str
    nome_novo: str

    _validar = field_validator("nome_antigo", "nome_novo")(validar_nome)


def listar(conexao):
    with conexao.cursor() as cursor:
        cursor.execute(f"SELECT nome FROM ({CATALOGO}) AS catalogo WHERE btrim(nome) <> '' ORDER BY nome")
        return [linha[0] for linha in cursor.fetchall()]


def _existe(cursor, nome):
    cursor.execute(f"SELECT 1 FROM ({CATALOGO}) AS catalogo WHERE nome = %s", (nome,))
    return cursor.fetchone() is not None


@contextmanager
def _alteracao(conexao):
    try:
        with conexao.cursor() as cursor:
            cursor.execute("LOCK TABLE categorias_boletos IN SHARE ROW EXCLUSIVE MODE")
            yield cursor
        conexao.commit()
    except Exception:
        conexao.rollback()
        raise


def criar(conexao, nome):
    with _alteracao(conexao) as cursor:
        if _existe(cursor, nome):
            raise HTTPException(409, "Já existe uma categoria com esse nome.")
        cursor.execute("INSERT INTO categorias_boletos (nome) VALUES (%s)", (nome,))


def alterar(conexao, antigo, novo, *, mesclar=False):
    with _alteracao(conexao) as cursor:
        if not _existe(cursor, antigo):
            raise HTTPException(404, "Categoria não encontrada.")
        if antigo == novo:
            return
        if not mesclar and _existe(cursor, novo):
            raise HTTPException(409, "Esse nome já existe. Use Mesclar para unir as categorias.")

        cursor.execute("SELECT categoria FROM metas_categorias WHERE categoria IN (%s, %s)", (antigo, novo))
        if len(cursor.fetchall()) == 2:
            raise HTTPException(409, "As duas categorias têm metas. Ajuste as metas antes de mesclar.")

        cursor.execute("INSERT INTO categorias_boletos (nome) VALUES (%s) ON CONFLICT DO NOTHING", (novo,))
        cursor.execute("UPDATE boletos SET categoria = %s WHERE categoria = %s", (novo, antigo))
        cursor.execute("UPDATE boletos_arquivados SET categoria = %s WHERE categoria = %s", (novo, antigo))
        cursor.execute("UPDATE modelos_recorrentes SET categoria = %s WHERE categoria = %s", (novo, antigo))
        cursor.execute("UPDATE metas_categorias SET categoria = %s WHERE categoria = %s", (novo, antigo))
        cursor.execute("DELETE FROM categorias_boletos WHERE nome = %s", (antigo,))
