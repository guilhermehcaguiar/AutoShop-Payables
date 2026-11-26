def test_recorte_de_vencimento_em_relatorios_e_projecao(client, token_admin):
    headers = {"Authorization": f"Bearer {token_admin}"}

    def boleto(dia, valor, categoria="Peças"):
        resposta = client.post("/boletos/", headers=headers, json={
            "fornecedor": "Oficina", "valor": valor, "vencimento": dia, "categoria": categoria,
        })
        assert resposta.status_code == 200
        return resposta.json()["id"]

    boleto("2024-02-19", 100)
    pago = boleto("2024-02-20", 20)
    boleto("2024-02-29", 30, "Ferramentas")
    boleto("2024-03-01", 200)
    assert client.patch(f"/boletos/{pago}/pagar", headers=headers).status_code == 200

    recorte = {"ano": 2024, "mes": 2, "dia_inicio": 20}
    mensal = client.get("/relatorio/mensal", headers=headers, params=recorte).json()
    assert mensal == {"ano": 2024, "mes": 2, "total_pago": 20, "total_pendente": 30, "total_boletos": 2}
    fornecedores = client.get("/relatorio/fornecedores", headers=headers, params=recorte).json()
    assert fornecedores == [{"fornecedor": "Oficina", "total": 50, "quantidade": 2}]
    categorias = client.get("/relatorio/categorias", headers=headers, params={**recorte, "status": "Pago"}).json()
    assert categorias == [{"categoria": "Peças", "total": 20, "quantidade": 1}]
    projecao = client.get("/boletos/projecao-fluxo", headers=headers, params=recorte).json()
    assert projecao["Semana 3"] == []
    assert projecao["Semana 4"] == [{"categoria": "Ferramentas", "total": 30, "quantidade": 1}]
    assert projecao["Mês 2"] == [{"categoria": "Peças", "total": 200, "quantidade": 1}]

    limite_superior = client.get("/relatorio/mensal", headers=headers, params={"ano": 2024, "mes": 2, "dia_fim": 20}).json()
    assert limite_superior["total_pendente"] == 100
    assert limite_superior["total_boletos"] == 2


def test_intervalo_invalido_e_ultimo_dia_de_dezembro(client, token_admin):
    headers = {"Authorization": f"Bearer {token_admin}"}
    for rota in ("/relatorio/mensal", "/relatorio/fornecedores", "/relatorio/categorias", "/boletos/projecao-fluxo"):
        for params in ({"ano": 2026, "mes": 2, "dia_fim": 29}, {"ano": 2026, "mes": 13},
                       {"ano": 2026, "mes": 12, "dia_inicio": 15, "dia_fim": 14}):
            assert client.get(rota, headers=headers, params=params).status_code == 422

    for dia, valor in (("2026-12-31", 25), ("2027-01-01", 50)):
        assert client.post("/boletos/", headers=headers, json={
            "fornecedor": "Oficina", "valor": valor, "vencimento": dia, "categoria": "Peças",
        }).status_code == 200
    parametros = {"ano": 2026, "mes": 12, "dia_inicio": 31, "dia_fim": 31}
    projecao = client.get("/boletos/projecao-fluxo", headers=headers, params=parametros).json()
    assert projecao["Semana 4"] == [{"categoria": "Peças", "total": 25, "quantidade": 1}]
    assert projecao["Mês 2"] == [{"categoria": "Peças", "total": 50, "quantidade": 1}]
