import { normalizarBoleto } from './boleto.js';
import { parseValorBR } from './formatar.js';

const formularioVazio = {
  fornecedor: '', valor: '', vencimento: '', codigo_barras: '', categoria: '', descricao: '', previsao: false, recorrente: false,
};

export function chaveRascunho(perfil) {
  try {
    const { username, nome } = JSON.parse(perfil || '{}');
    return `atend-rascunho-${username || nome || ''}`;
  } catch {
    return 'atend-rascunho';
  }
}

export function iniciarCadastro(boleto, rascunho) {
  if (boleto) {
    return { form: {
      fornecedor: boleto.fornecedor,
      valor: Number(boleto.valor).toFixed(2).replace('.', ','),
      vencimento: boleto.vencimento,
      codigo_barras: boleto.codigo_barras || '',
      categoria: boleto.categoria || '',
      descricao: boleto.descricao || '',
      previsao: !boleto.codigo_barras,
      recorrente: false,
    }, contaSalva: false };
  }
  const salvo = rascunho.ler();
  const contaSalva = salvo?.contaSalva === true;
  return { form: { ...formularioVazio, ...(contaSalva ? salvo.form : salvo) }, contaSalva };
}

export function rascunhoSessao(armazenamento, chave) {
  return {
    ler() {
      try { return JSON.parse(armazenamento().getItem(chave) || 'null'); }
      catch { return null; }
    },
    gravar(valor) {
      try { armazenamento().setItem(chave, JSON.stringify(valor)); }
      catch { /* O formulário continua utilizável sem armazenamento. */ }
    },
    limpar() {
      try { armazenamento().removeItem(chave); }
      catch { /* Armazenamento indisponível. */ }
    },
  };
}

export async function salvarCadastro({ form, inicial, boletoId, contaSalva, rascunho, enviar, aoSalvarConta }) {
  const valor = parseValorBR(form.valor);
  if (!valor || valor <= 0) throw new Error('Informe um valor maior que zero. Ex.: 1.500,00.');
  const codigo = form.previsao ? '' : normalizarBoleto(form.codigo_barras);
  const fornecedor = form.fornecedor.trim();
  const categoria = form.categoria.trim();
  if (!fornecedor || !categoria || !form.vencimento) {
    throw new Error('Preencha fornecedor, categoria e vencimento.');
  }
  const dados = {
    fornecedor, valor, vencimento: form.vencimento, codigo_barras: codigo, descricao: form.descricao.trim() || null,
  };
  if (!boletoId || categoria !== inicial.categoria.trim()) dados.categoria = categoria;
  const salvarModelo = !boletoId && form.recorrente;

  if (!contaSalva) {
    await enviar(boletoId ? `/boletos/${boletoId}` : '/boletos/', {
      method: boletoId ? 'PUT' : 'POST', body: JSON.stringify(dados),
    });
    if (salvarModelo) rascunho.gravar({ form, contaSalva: true });
    aoSalvarConta(salvarModelo);
  }
  if (salvarModelo) {
    await enviar('/boletos/recorrentes', {
      method: 'POST', body: JSON.stringify({ ...dados, vencimento_dia: Number(form.vencimento.slice(8, 10)) }),
    });
  }
  if (!boletoId) rascunho.limpar();
}
