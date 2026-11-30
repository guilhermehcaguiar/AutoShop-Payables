export function periodoRelatorio(ano, mes, diaInicio, diaFim) {
  const data = new Date(0);
  data.setUTCFullYear(ano, mes, 0);
  const ultimoDia = data.getUTCDate();
  const inicio = diaInicio ? Number(diaInicio) : 1;
  const fim = diaFim ? Number(diaFim) : ultimoDia;
  if (!Number.isInteger(inicio) || !Number.isInteger(fim) || inicio < 1 || fim > ultimoDia || inicio > fim) {
    throw new Error('Informe um intervalo de dias válido.');
  }

  const params = new URLSearchParams({ ano, mes });
  if (diaInicio) params.set('dia_inicio', inicio);
  if (diaFim) params.set('dia_fim', fim);
  return { params, dias: fim - inicio + 1, intervalo: diaInicio || diaFim ? `${inicio}/${fim}` : '' };
}

function consultasDoPeriodo(consultar, periodo, options, status) {
  const agrupado = new URLSearchParams(periodo.params);
  if (status) agrupado.set('status', status);
  return {
    mensal: () => consultar(`/relatorio/mensal?${periodo.params}`, options),
    fornecedores: () => consultar(`/relatorio/fornecedores?${agrupado}`, options),
    categorias: () => consultar(`/relatorio/categorias?${agrupado}`, options),
    projecao: () => consultar(`/boletos/projecao-fluxo?${periodo.params}`, options),
    evolucao: () => consultar('/boletos/evolucao-mensal', options),
  };
}

export function consultarRelatorio(consultar, periodo, status, signal) {
  const { mensal, fornecedores, categorias, projecao, evolucao } = consultasDoPeriodo(consultar, periodo, { signal }, status);
  return Promise.all([mensal(), fornecedores(), categorias(), projecao(), evolucao()]);
}

export function consultarDre(consultar, periodo) {
  const { mensal, categorias } = consultasDoPeriodo(consultar, periodo);
  return Promise.all([mensal(), categorias()]);
}
