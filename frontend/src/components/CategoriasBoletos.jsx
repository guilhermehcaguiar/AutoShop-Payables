import { useEffect, useState } from 'react';
import { apiJson } from '../api.js';
import Icon from './Icon.jsx';

export default function CategoriasBoletos({ mostrarToast, onCategoriasAlteradas }) {
  const [categorias, setCategorias] = useState(null);
  const [edicao, setEdicao] = useState(null);
  const [erroLista, setErroLista] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiJson('/categorias/', { signal: controller.signal })
      .then(dados => { if (!controller.signal.aborted) setCategorias(dados); })
      .catch(e => { if (!controller.signal.aborted) setErroLista(e.message); });
    return () => controller.abort();
  }, [tentativa]);

  const abrir = (modo, antigo = '') => { setEdicao({ modo, antigo, nome: modo === 'renomear' ? antigo : '' }); setErro(''); };
  const salvar = async event => {
    event.preventDefault();
    const nome = edicao.nome.trim();
    if (salvando || !nome) return;

    setSalvando(true);
    setErro('');
    const criar = edicao.modo === 'criar';
    const mesclar = edicao.modo === 'mesclar';
    try {
      await apiJson(mesclar ? '/admin/mesclar-categorias' : '/categorias/', {
        method: criar || mesclar ? 'POST' : 'PATCH',
        body: JSON.stringify(criar ? { nome } : { nome_antigo: edicao.antigo, nome_novo: nome }),
      });
      setCategorias(lista => [...new Set([...lista.filter(categoria => categoria !== edicao.antigo), nome])].sort((a, b) => a.localeCompare(b, 'pt-BR')));
      if (!criar) onCategoriasAlteradas();
      setEdicao(null);
      mostrarToast(mesclar ? 'Categorias mescladas.' : 'Categoria salva.');
    } catch (e) {
      setErro(e.message);
    } finally { setSalvando(false); }
  };

  if (erroLista) return <div className="notice notice-error" role="alert">{erroLista} <button type="button" className="link-button" onClick={() => { setErroLista(''); setTentativa(n => n + 1); }}>Tentar novamente</button></div>;
  if (!categorias) return <p className="subtle" role="status">Carregando categorias…</p>;

  return <div className="space-y-3">
    <button type="button" className="button-primary" disabled={!!edicao} onClick={() => abrir('criar')}><Icon name="mais" size={16} />Criar categoria</button>
    {edicao && <form className="notice" onSubmit={salvar}>
      <div className="field">
        <label htmlFor="gerenciar-categoria">{edicao.modo === 'mesclar' ? `Mesclar “${edicao.antigo}” com` : 'Nome da categoria'}</label>
        {edicao.modo === 'mesclar'
          ? <select id="gerenciar-categoria" value={edicao.nome} disabled={salvando} required onChange={event => setEdicao({ ...edicao, nome: event.target.value })}><option value="">Selecione uma categoria</option>{categorias.filter(nome => nome !== edicao.antigo).map(nome => <option key={nome}>{nome}</option>)}</select>
          : <input id="gerenciar-categoria" value={edicao.nome} disabled={salvando} required maxLength={255} onChange={event => setEdicao({ ...edicao, nome: event.target.value })} />}
      </div>
      {erro && <p className="notice notice-error" role="alert">{erro}</p>}
      <div className="actions-row">
        <button type="submit" className="button-primary" disabled={salvando || !edicao.nome.trim()}>{salvando ? 'Salvando…' : edicao.modo === 'mesclar' ? 'Confirmar mesclagem' : 'Salvar categoria'}</button>
        <button type="button" className="button-secondary" disabled={salvando} onClick={() => setEdicao(null)}>Cancelar</button>
      </div>
    </form>}
    {!categorias.length && <p className="subtle">Nenhuma categoria cadastrada.</p>}
    <ul className="space-y-2">{categorias.map(nome => <li key={nome} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-atend-border px-4 py-3">
      <strong className="text-sm break-all">{nome}</strong>
      <div className="actions-row">
        <button type="button" className="button-secondary" aria-label={`Renomear ${nome}`} disabled={!!edicao} onClick={() => abrir('renomear', nome)}>Renomear</button>
        <button type="button" className="button-secondary" aria-label={`Mesclar ${nome}`} disabled={!!edicao || categorias.length < 2} onClick={() => abrir('mesclar', nome)}>Mesclar</button>
      </div>
    </li>)}</ul>
  </div>;
}
