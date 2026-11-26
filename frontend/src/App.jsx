import { useState, useMemo, useCallback, useEffect, useSyncExternalStore, lazy, Suspense } from 'react';
import { apiFetch, apiJson, exigirSucesso } from './api.js';
import { dataLocal, filtrarBoletos, selecionaveis, resumoPrazo, moeda } from './boletosView.js';
import Sidebar from './components/Sidebar.jsx';
import Icon from './components/Icon.jsx';
import Toast from './components/Toast.jsx';
import BoletosList from './components/BoletosList.jsx';
import ModalNovoBoleto from './components/ModalNovoBoleto.jsx';
import ModalAcaoBoleto from './components/ModalAcaoBoleto.jsx';
import ModalPagamento from './components/ModalPagamento.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import Login from './components/Login.jsx';

const FornecedoresPage = lazy(() => import('./components/FornecedoresPage.jsx'));
const RelatoriosPage = lazy(() => import('./components/RelatoriosPage.jsx'));
const AuditoriaPage = lazy(() => import('./components/AuditoriaPage.jsx'));
const AdminPage = lazy(() => import('./components/AdminPage.jsx'));
const MetasPage = lazy(() => import('./components/MetasPage.jsx'));
const PaginaPerfil = lazy(() => import('./components/PaginaPerfil.jsx'));
const titulos = { dashboard: 'Resumo', boletos: 'Contas a pagar', fornecedores: 'Fornecedores', relatorios: 'Relatórios', auditoria: 'Histórico', admin: 'Administração', metas: 'Metas', perfil: 'Meu perfil' };
const filtrosIniciais = () => ({ mes: dataLocal().slice(0, 7), inicio: '', fim: '', status: 'todos', dia: '', fornecedor: '', busca: '' });
const consultaDesktop = window.matchMedia('(min-width: 1024px)');
const desktopAtual = () => consultaDesktop.matches;
const observarDesktop = callback => {
  consultaDesktop.addEventListener('change', callback);
  return () => consultaDesktop.removeEventListener('change', callback);
};
const cardsPrazo = [
  { status: 'vencidos', titulo: 'Vencidos', icone: 'alerta', tom: 'danger' },
  { status: 'vencendo', titulo: 'Vencem hoje', icone: 'calendario', tom: 'warning' },
  { status: 'proximos', titulo: 'Próximos 7 dias', icone: 'boleto', tom: 'success' },
];

export default function App() {
  const [estaLogado, setEstaLogado] = useState(false);
  const [username, setUsername] = useState('');
  const [senha, setSenha] = useState('');
  const [carregandoLogin, setCarregandoLogin] = useState(false);
  const [erro, setErro] = useState('');
  const [perfil, setPerfil] = useState({});
  const [boletos, setBoletos] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [erroLista, setErroLista] = useState('');
  const [sidebarAberta, setSidebarAberta] = useState(false);
  const [sidebarCompacta, setSidebarCompacta] = useState(false);
  const desktop = useSyncExternalStore(observarDesktop, desktopAtual);
  const [pagina, setPagina] = useState('dashboard');
  const [tema, setTema] = useState(() => localStorage.getItem('atend-tema') || 'dark');
  const [filtros, setFiltros] = useState(filtrosIniciais);
  const [selecionados, setSelecionados] = useState(new Set());
  const [pg, setPg] = useState(1);
  const [cadastro, setCadastro] = useState(null);
  const [detalhe, setDetalhe] = useState(null);
  const [pagamento, setPagamento] = useState(null);
  const [confirmacao, setConfirmacao] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [toast, setToast] = useState({});
  const mostrarToast = useCallback((mensagem, tipo = 'sucesso') => setToast({ mensagem, tipo, visivel: true }), []);
  const fecharToast = useCallback(() => setToast(t => ({ ...t, visivel: false })), []);
  const sair = useCallback(() => {
    localStorage.removeItem('token'); localStorage.removeItem('usuarioPerfil');
    setEstaLogado(false); setSenha(''); setBoletos([]); setSelecionados(new Set()); setSidebarAberta(false);
    setCadastro(null); setDetalhe(null); setPagamento(null); setConfirmacao(null); setPagina('dashboard');
  }, []);
  const carregar = useCallback(async () => {
    if (!localStorage.getItem('token')) return;
    setCarregando(true); setErroLista('');
    try { setBoletos(await apiJson('/boletos/')); }
    catch (e) { setErroLista(e.message); }
    finally { setCarregando(false); }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const salvo = JSON.parse(localStorage.getItem('usuarioPerfil') || 'null');
        if (salvo && localStorage.getItem('token')) { setPerfil(salvo); setEstaLogado(true); carregar(); }
      } catch { sair(); }
    }, 0);
    const expirar = () => { sair(); setErro('Sua sessão expirou. Entre novamente para continuar. Seu rascunho de cadastro foi preservado.'); };
    window.addEventListener('sessao-expirada', expirar);
    return () => { clearTimeout(t); window.removeEventListener('sessao-expirada', expirar); };
  }, [carregar, sair]);
  useEffect(() => {
    localStorage.setItem('atend-tema', tema);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const aplicar = () => document.documentElement.setAttribute('data-theme', tema === 'system' ? mq.matches ? 'dark' : 'light' : tema);
    aplicar(); mq.addEventListener('change', aplicar);
    return () => mq.removeEventListener('change', aplicar);
  }, [tema]);
  useEffect(() => {
    if (!estaLogado) return;
    const id = setInterval(() => { if (document.visibilityState === 'visible' && !pagamento && !cadastro) carregar(); }, 60000);
    return () => clearInterval(id);
  }, [estaLogado, pagamento, cadastro, carregar]);

  const hoje = dataLocal();
  const filtrados = useMemo(() => filtrarBoletos(boletos, filtros, hoje), [boletos, filtros, hoje]);
  const visiveis = new Set(selecionaveis(filtrados).map(b => b.id));
  const selecionadosAtivos = new Set([...selecionados].filter(id => visiveis.has(id)));
  const itensSelecionados = filtrados.filter(b => selecionadosAtivos.has(b.id));
  const atual = Math.min(pg, Math.max(1, Math.ceil(filtrados.length / 25)));
  const prazos = resumoPrazo(boletos, hoje);
  const total = lista => lista.reduce((s, b) => s + Number(b.valor), 0);
  const periodo = filtrarBoletos(boletos, { mes: filtros.mes, status: 'todos' }, hoje);
  const pagoNoMes = total(periodo.filter(b => b.status === 'Pago'));
  const abertoNoMes = total(selecionaveis(periodo));
  const proporcaoPaga = pagoNoMes + abertoNoMes > 0
    ? Math.min(100, Math.max(0, (pagoNoMes / (pagoNoMes + abertoNoMes)) * 100)) : 0;
  const meses = useMemo(() => {
    const opcoes = new Set([dataLocal().slice(0, 7), filtros.mes, ...boletos.map(b => b.vencimento.slice(0, 7))]);
    const agora = new Date();
    for (let i = -12; i <= 24; i++) opcoes.add(dataLocal(new Date(agora.getFullYear(), agora.getMonth() + i, 1)).slice(0, 7));
    return [...opcoes].sort().map(valor => ({ valor, rotulo: new Date(valor + '-01T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) }));
  }, [boletos, filtros.mes]);
  const mudarFiltros = mudanca => { setFiltros(f => mudanca.limpar ? { ...filtrosIniciais(), mes: f.mes } : { ...f, ...mudanca }); setPg(1); setSelecionados(new Set()); };
  const navegar = id => { setPagina(id); setSidebarAberta(false); setSelecionados(new Set()); };
  const togglePagina = itens => {
    const ids = selecionaveis(itens).map(b => b.id);
    const todos = ids.every(id => selecionadosAtivos.has(id));
    setSelecionados(new Set(todos ? [...selecionadosAtivos].filter(id => !ids.includes(id)) : [...selecionadosAtivos, ...ids]));
  };
  const login = async e => {
    e.preventDefault(); if (carregandoLogin) return;
    setCarregandoLogin(true); setErro('');
    try {
      const dados = await apiJson('/login', { method: 'POST', body: new URLSearchParams({ username, password: senha }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const usuario = { ...dados.usuario, username };
      localStorage.setItem('token', dados.access_token); localStorage.setItem('usuarioPerfil', JSON.stringify(usuario));
      setPerfil(usuario); setEstaLogado(true); setSenha(''); await carregar();
    } catch (e) { setErro(e.message); }
    finally { setCarregandoLogin(false); }
  };
  const confirmar = async () => {
    if (ocupado) return; setOcupado(true); setConfirmacao(c => ({ ...c, erro: '' }));
    try {
      await apiJson(`/boletos/${confirmacao.id}${confirmacao.tipo === 'desfazer' ? '/desfazer-pagamento' : ''}`, { method: confirmacao.tipo === 'desfazer' ? 'PATCH' : 'DELETE' });
      setConfirmacao(null); mostrarToast(confirmacao.tipo === 'desfazer' ? 'Pagamento desfeito.' : 'Conta excluída.'); await carregar();
    } catch (e) { setConfirmacao(c => c ? { ...c, erro: e.message } : c); }
    finally { setOcupado(false); }
  };
  const exportar = async () => {
    try {
      const resp = await exigirSucesso(await apiFetch('/boletos/exportar-csv'));
      const url = URL.createObjectURL(await resp.blob()); const a = document.createElement('a');
      a.href = url; a.download = `boletos_${hoje}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      mostrarToast('CSV com todas as contas exportado.');
    } catch (e) { mostrarToast(e.message, 'erro'); }
  };
  if (!estaLogado) return <Login username={username} senha={senha} setUsername={setUsername} setSenha={setSenha} erro={erro} carregando={carregandoLogin} onSubmit={login} />;
  const menuAberto = !desktop && sidebarAberta;
  const mostrarResumo = pagina === 'dashboard';
  const nomeMes = meses.find(mes => mes.valor === filtros.mes)?.rotulo;
  const novoBoleto = () => setCadastro({});
  const iniciais = (perfil.nome || perfil.username || '').trim().split(/\s+/).slice(0, 2).map(nome => nome[0]).join('');

  return <div className="app-shell">
    <a className="skip-link" href="#conteudo" inert={menuAberto}>Ir para o conteúdo</a>
    <Sidebar aberta={menuAberto} setAberta={setSidebarAberta} desktop={desktop} compacta={sidebarCompacta} paginaAtual={pagina} setPaginaAtual={navegar} onSair={sair} tema={tema} onTemaChange={setTema} notificacoes={{ atrasados: prazos.vencidos.quantidade }} usuarioAdmin={perfil.admin} />
    <div className="app-content" inert={menuAberto}>
      <header className="app-header">
        <div className="app-header-path">
          <button
            type="button"
            className="icon-button app-menu-toggle"
            onClick={() => desktop ? setSidebarCompacta(v => !v) : setSidebarAberta(true)}
            aria-label={desktop && !sidebarCompacta ? 'Recolher menu' : 'Abrir menu'}
            aria-expanded={desktop ? !sidebarCompacta : menuAberto}
            aria-controls="app-sidebar"
          ><Icon name={desktop ? 'painel' : 'menu'} /></button>
          <span className="app-header-brand">Financeiro</span>
          <span className="app-header-separator" aria-hidden="true">/</span>
          <span className="app-header-location">{titulos[pagina]}</span>
        </div>
        <button type="button" className="profile-trigger" aria-label="Meu perfil" onClick={() => navegar('perfil')}>
          <span className="profile-initials" aria-hidden="true">{iniciais || <Icon name="usuario" size={16} />}</span>
          <span className="profile-name">{perfil.nome || perfil.username}</span>
        </button>
      </header>
      <main className="app-main" id="conteudo" tabIndex={-1}>
        {mostrarResumo && <>
          <div className="dashboard-heading">
            <div>
              <time className="dashboard-date" dateTime={hoje}><Icon name="calendario" size={15} />{new Date(hoje + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</time>
              <h1>Resumo financeiro</h1>
              <p>Contas vencidas e vencimentos dos próximos dias.</p>
            </div>
            <button type="button" className="button-primary" onClick={novoBoleto}><Icon name="mais" size={18} />Novo Boleto</button>
          </div>
          <div className="summary-grid dashboard-summary">
            {cardsPrazo.map(({ status, titulo, icone, tom }) => {
              const { quantidade, valor } = prazos[status];
              return <button
                key={status}
                type="button"
                className={`summary-card ${tom}`}
                aria-controls="lista-contas"
                aria-pressed={filtros.status === status}
                onClick={() => mudarFiltros({ status: filtros.status === status ? 'todos' : status, inicio: '', fim: '', dia: '' })}
              >
                <span className="summary-label"><span className="summary-icon"><Icon name={icone} size={18} /></span>{titulo}</span>
                <strong>{carregando || erroLista ? '—' : moeda(valor)}</strong>
                <span className="summary-card-footer"><span>{carregando || erroLista ? '—' : `${quantidade} ${quantidade === 1 ? 'conta' : 'contas'}`}</span><Icon name="seta" size={16} /></span>
              </button>;
            })}
          </div>
          <section className="period-summary" aria-label="Resumo mensal">
            <div className="period-summary-heading"><h2>Resumo mensal</h2><p>{nomeMes}</p></div>
            <div className="period-bar" aria-hidden="true"><span style={{ width: `${carregando || erroLista ? 0 : proporcaoPaga}%` }} /></div>
            <div className="period-totals">
              <button type="button" className="period-total period-total-paid" aria-pressed={filtros.status === 'pagos'} onClick={() => mudarFiltros({ status: 'pagos', inicio: '', fim: '', dia: '' })}><span>Pago</span><strong>{carregando || erroLista ? '—' : moeda(pagoNoMes)}</strong></button>
              <button type="button" className="period-total" aria-pressed={filtros.status === 'pendentes'} onClick={() => mudarFiltros({ status: 'pendentes', inicio: '', fim: '', dia: '' })}><span>Em aberto</span><strong>{carregando || erroLista ? '—' : moeda(abertoNoMes)}</strong></button>
            </div>
          </section>
        </>}
        {['dashboard', 'boletos'].includes(pagina) && <BoletosList noResumo={mostrarResumo} itens={filtrados.slice((atual - 1) * 25, atual * 25)} filtros={filtros} onFiltros={mudarFiltros} meses={meses} fornecedores={[...new Set(boletos.map(b => b.fornecedor))].sort()} selecionados={selecionadosAtivos} onSelecionar={id => { const n = new Set(selecionadosAtivos); if (n.has(id)) n.delete(id); else n.add(id); setSelecionados(n); }} onSelecionarPagina={togglePagina} onAbrir={setDetalhe} onNovo={novoBoleto} onCSV={exportar} carregando={carregando} erro={erroLista} onTentar={carregar} pg={atual} onPagina={setPg} totalItens={filtrados.length} totalValor={total(filtrados)} hoje={hoje} />}
        <Suspense fallback={<div className="empty-state" role="status">Carregando página...</div>}>
          {pagina === 'perfil' && <PaginaPerfil usuarioPerfil={perfil} />}
          {pagina === 'fornecedores' && <FornecedoresPage mostrarToast={mostrarToast} />}
          {pagina === 'relatorios' && <RelatoriosPage mostrarToast={mostrarToast} />}
          {pagina === 'auditoria' && <AuditoriaPage />}
          {pagina === 'admin' && perfil.admin && <AdminPage mostrarToast={mostrarToast} onCategoriasAlteradas={carregar} />}
          {pagina === 'metas' && <MetasPage mostrarToast={mostrarToast} />}
        </Suspense>
      </main>
    </div>
    {selecionadosAtivos.size > 0 && !carregando && !erroLista && ['dashboard', 'boletos'].includes(pagina) && <div className="batch-bar"><span>{selecionadosAtivos.size} selecionadas · <strong>{moeda(total(itensSelecionados))}</strong></span><button type="button" className="button-secondary" onClick={() => setSelecionados(new Set())}>Limpar seleção</button><button type="button" className="button-primary" onClick={() => setPagamento(itensSelecionados)}>Registrar pagamentos</button></div>}
    <Toast {...toast} onFechar={fecharToast} />
    {cadastro && <ModalNovoBoleto aberto podeRecorrencia={!!perfil.admin} onFechar={() => setCadastro(null)} onBoletoCriado={() => { carregar(); mostrarToast('Conta salva.'); }} boletoEditando={cadastro.id ? cadastro : null} />}
    <ModalAcaoBoleto aberto={!!detalhe} boleto={detalhe} onFechar={() => setDetalhe(null)} onEditar={b => { setDetalhe(null); setCadastro(b); }} onPagar={id => { setDetalhe(null); setPagamento([boletos.find(b => b.id === id)]); }} onDeletar={id => { setDetalhe(null); setConfirmacao({ tipo: 'excluir', id }); }} onDesfazerPagamento={id => { setDetalhe(null); setConfirmacao({ tipo: 'desfazer', id }); }} />
    {pagamento && <ModalPagamento aberto boletos={pagamento} onFechar={() => setPagamento(null)} onConfirmado={() => { setPagamento(null); setSelecionados(new Set()); carregar(); mostrarToast('Pagamento registrado.'); }} />}
    <ConfirmDialog erro={confirmacao?.erro} aberto={!!confirmacao} titulo={confirmacao?.tipo === 'desfazer' ? 'Desfazer pagamento?' : 'Excluir conta?'} mensagem={confirmacao?.tipo === 'desfazer' ? 'A conta voltará a ficar pendente. O registro do pagamento será removido.' : 'A conta sairá da lista. Um administrador pode restaurá-la na lixeira.'} onConfirmar={confirmar} onCancelar={() => setConfirmacao(null)} carregando={ocupado} />
  </div>;
}
