import assert from 'node:assert/strict';
import test from 'node:test';
import { consultarDre, consultarRelatorio, periodoRelatorio } from '../src/relatorios.js';

test('tela e DRE enviam o mesmo recorte e usam os dias inclusivos', async () => {
  const periodo = periodoRelatorio(2024, 2, '20', '');
  assert.equal(periodo.dias, 10);
  assert.equal(periodo.intervalo, '20/29');
  assert.equal(periodoRelatorio(2026, 4, '', '3').dias, 3);
  assert.equal(periodoRelatorio(2026, 12, '', '').dias, 31);
  assert.throws(() => periodoRelatorio(2026, 2, '29', ''), /intervalo/);

  const consultar = async (caminho, opcoes) => ({ caminho, opcoes });
  const signal = new AbortController().signal;
  const tela = await consultarRelatorio(consultar, periodo, 'Pago', signal);
  const dre = await consultarDre(consultar, periodo);
  assert.deepEqual(tela.map(r => r.caminho), [
    '/relatorio/mensal?ano=2024&mes=2&dia_inicio=20',
    '/relatorio/fornecedores?ano=2024&mes=2&dia_inicio=20&status=Pago',
    '/relatorio/categorias?ano=2024&mes=2&dia_inicio=20&status=Pago',
    '/boletos/projecao-fluxo?ano=2024&mes=2&dia_inicio=20',
    '/boletos/evolucao-mensal',
  ]);
  assert.ok(tela.every(r => r.opcoes.signal === signal));
  assert.deepEqual(dre.map(r => r.caminho), [
    '/relatorio/mensal?ano=2024&mes=2&dia_inicio=20',
    '/relatorio/categorias?ano=2024&mes=2&dia_inicio=20',
  ]);
});
