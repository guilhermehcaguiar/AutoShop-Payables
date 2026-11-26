def _headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_criar_e_renomear_categoria_sem_boletos(client, token_admin, token_user):
    admin = _headers(token_admin)
    usuario = _headers(token_user)

    assert client.post("/categorias/", json={"nome": "  "}, headers=admin).status_code == 422
    assert client.post("/categorias/", json={"nome": "  Ferramentas  "}, headers=admin).status_code == 201
    assert "Ferramentas" in client.get("/categorias/", headers=usuario).json()
    assert client.post("/categorias/", json={"nome": "Ferramentas"}, headers=admin).status_code == 409

    dados = {"nome_antigo": "Ferramentas", "nome_novo": "Ferramental"}
    assert client.patch("/categorias/", json=dados, headers=usuario).status_code == 403
    assert client.patch("/categorias/", json=dados, headers=admin).json() == {"nome": "Ferramental"}
    nomes = client.get("/categorias/", headers=usuario).json()
    assert "Ferramental" in nomes
    assert "Ferramentas" not in nomes


def test_renomear_categoria_atualiza_boletos_modelos_e_metas(client, token_admin):
    headers = _headers(token_admin)
    conta = {"fornecedor": "Oficina", "valor": 150, "vencimento": "2026-07-15", "categoria": "Ferragens"}
    assert client.post("/boletos/", json=conta, headers=headers).status_code == 200
    modelo = {"fornecedor": conta["fornecedor"], "valor": conta["valor"], "categoria": conta["categoria"], "vencimento_dia": 15}
    assert client.post("/boletos/recorrentes", json=modelo, headers=headers).status_code == 200
    assert client.post("/metas/", json={"categoria": "Ferragens", "limite_mensal": 500}, headers=headers).status_code == 200
    assert "Ferragens" in client.get("/categorias/", headers=headers).json()

    assert client.patch("/categorias/", json={"nome_antigo": "Ferragens", "nome_novo": "Ferramental"}, headers=headers).status_code == 200
    for endpoint in ("/boletos/", "/boletos/recorrentes", "/metas/"):
        assert [item["categoria"] for item in client.get(endpoint, headers=headers).json()] == ["Ferramental"]


def test_mesclar_distingue_renomeacao_e_preserva_metas(client, token_admin):
    headers = _headers(token_admin)
    for nome in ("Peças", "Insumos"):
        assert client.post("/categorias/", json={"nome": nome}, headers=headers).status_code == 201
    dados = {"nome_antigo": "Peças", "nome_novo": "Insumos"}
    assert client.patch("/categorias/", json=dados, headers=headers).status_code == 409

    for nome in ("Peças", "Insumos"):
        assert client.post("/metas/", json={"categoria": nome, "limite_mensal": 400}, headers=headers).status_code == 200
    assert client.post("/admin/mesclar-categorias", json=dados, headers=headers).status_code == 409
    metas = client.get("/metas/", headers=headers).json()
    assert {m["categoria"] for m in metas} == {"Peças", "Insumos"}
    meta_origem = next(m for m in metas if m["categoria"] == "Peças")
    assert client.delete(f"/metas/{meta_origem['id']}", headers=headers).status_code == 200

    assert client.post("/admin/mesclar-categorias", json=dados, headers=headers).status_code == 200
    assert client.get("/categorias/", headers=headers).json() == ["Insumos"]
