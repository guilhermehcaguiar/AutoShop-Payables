import assert from 'node:assert/strict';
import test from 'node:test';
import { chaveRascunho, iniciarCadastro, rascunhoSessao, salvarCadastro } from '../src/cadastroBoleto.js';

test('retoma o modelo recorrente após reabrir um cadastro de conta já salva', async () => {
  const dados = new Map();
  const storage = {
    getItem: chave => dados.get(chave),
    setItem: (chave, valor) => dados.set(chave, valor),
    removeItem: chave => dados.delete(chave),
  };
  const chave = chaveRascunho('{"username":"oficina"}');
  const rascunho = rascunhoSessao(() => storage, chave);
  rascunho.gravar({
    fornecedor: 'Oficina', valor: '125,00', vencimento: '2026-11-15', categoria: 'Peças', previsao: true, recorrente: true,
  });
  const chamadas = [];
  let falharModelo = true;
  const enviar = async (caminho, { body }) => {
    chamadas.push([caminho, JSON.parse(body)]);
    if (caminho.endsWith('/recorrentes') && falharModelo) throw new Error('Sessão expirada');
  };
  let contasSalvas = 0;
  const aoSalvarConta = () => { contasSalvas++; };
  const primeiraSessao = iniciarCadastro(null, rascunho);
  await assert.rejects(salvarCadastro({ ...primeiraSessao, rascunho, enviar, aoSalvarConta }), /Sessão expirada/);

  const reaberto = rascunhoSessao(() => storage, chave);
  const segundaSessao = iniciarCadastro(null, reaberto);
  assert.equal(segundaSessao.contaSalva, true);
  falharModelo = false;
  await salvarCadastro({ ...segundaSessao, rascunho: reaberto, enviar, aoSalvarConta });

  assert.equal(contasSalvas, 1);
  assert.deepEqual(chamadas.map(([caminho]) => caminho), ['/boletos/', '/boletos/recorrentes', '/boletos/recorrentes']);
  assert.equal(chamadas[0][1].codigo_barras, '');
  assert.equal(chamadas[2][1].vencimento_dia, 15);
  assert.equal(reaberto.ler(), null);
});
