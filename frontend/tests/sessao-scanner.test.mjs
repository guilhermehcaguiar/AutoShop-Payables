import assert from 'node:assert/strict';
import test from 'node:test';
import { criarCoordenadorScanner } from '../src/sessaoScanner.js';

const codigo = '00193373700000001000500940144816060680935031';

test('uma nova sessão aguarda a liberação da câmera e só ela pode entregar', async () => {
  const abrir = criarCoordenadorScanner();
  const eventos = [];
  const resultados = [];
  let resolverInicio;
  const leitorAntigo = {
    iniciar: aceitar => new Promise(resolve => {
      eventos.push('início antigo');
      resolverInicio = () => { aceitar(codigo); resolve(false); };
    }),
    liberar: async () => { eventos.push('liberação antiga'); },
    prepararFechamento: () => eventos.push('fechamento antigo'),
    remover: () => eventos.push('remoção antiga'),
  };
  const antigo = abrir(leitorAntigo, () => {}, valor => resultados.push(['antigo', valor]));
  await Promise.resolve();
  const fechamento = antigo.fechar();
  let aceitarAtual;
  const leitorAtual = {
    iniciar: async aceitar => { eventos.push('início atual'); aceitarAtual = aceitar; },
    liberar: async () => { eventos.push('liberação atual'); },
    prepararFechamento() {},
    remover() {},
  };
  const atual = abrir(leitorAtual, () => {}, valor => resultados.push(['atual', valor]));
  assert.deepEqual(eventos, ['início antigo', 'fechamento antigo']);

  resolverInicio();
  await fechamento;
  await Promise.resolve();
  assert.deepEqual(eventos.slice(2), ['liberação antiga', 'remoção antiga', 'início atual']);
  aceitarAtual(codigo);
  aceitarAtual(codigo);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(resultados, [['atual', codigo]]);
  await atual.fechar();
});
