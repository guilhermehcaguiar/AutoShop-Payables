import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { criarLeitorNavegador } from '../scannerNavegador.js';
import { criarCoordenadorScanner } from '../sessaoScanner.js';
import Dialog from './Dialog.jsx';

const abrirSessao = criarCoordenadorScanner();

function ScannerBoleto({ aberto, onScan, onFechar }) {
  const [estado, setEstado] = useState({ status: 'iniciando', erro: '', lanterna: false, lanternaDisponivel: false });
  const [tentativa, setTentativa] = useState(0);
  const sessao = useRef(null);
  const container = useRef(null);
  const onScanRef = useRef(onScan);
  useEffect(() => { onScanRef.current = onScan; }, [onScan]);

  useLayoutEffect(() => {
    if (!aberto) return;
    const atual = abrirSessao(
      criarLeitorNavegador(container.current),
      parcial => setEstado(anterior => ({ ...anterior, ...parcial })),
      codigo => onScanRef.current(codigo),
    );
    sessao.current = atual;
    return () => {
      sessao.current = null;
      atual.fechar();
    };
  }, [aberto, tentativa]);

  const handleFileUpload = e => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    sessao.current?.lerArquivo(arquivo);
  };
  const { status, erro, lanterna, lanternaDisponivel } = estado;

  if (!aberto) return null;
  return (
    <Dialog aberto={aberto} titulo="Escanear código de barras do boleto" label="Escanear boleto" onFechar={onFechar} largo>
      <div className="relative z-10 w-full max-w-lg">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-white">Escanear código de barras do boleto</h3>
          <button type="button" onClick={onFechar} aria-label="Fechar scanner" className="text-white text-xl">&times;</button>
        </div>
        <div ref={container} className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-black border border-atend-border">
          {status === 'escaneando' && lanternaDisponivel && (
            <button type="button" onClick={() => sessao.current?.alternarLanterna()} className="absolute top-3 right-3 bg-black/70 text-white rounded-lg px-3 py-2">
              {lanterna ? 'Desligar lanterna' : 'Ligar lanterna'}
            </button>
          )}
          {(status === 'iniciando' || status === 'processando') && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-white" role="status">
              {status === 'iniciando' ? 'Iniciando câmera...' : 'Processando leitura...'}
            </div>
          )}
          {status === 'erro' && <div className="absolute inset-0 flex items-center justify-center bg-black/80 px-6 text-center text-rose-400" role="alert">{erro}</div>}
        </div>
        {erro && status !== 'erro' && <p className="text-amber-300 text-sm mt-2" role="status">{erro}</p>}
        <div className="flex flex-wrap gap-3 mt-4">
          <label className={'flex-1 text-center bg-slate-800 text-slate-300 text-sm py-2.5 rounded-lg ' + (status === 'processando' ? 'opacity-50' : 'cursor-pointer')}>
            Escolher imagem
            <input type="file" accept="image/*" disabled={status === 'processando'} onChange={handleFileUpload} className="hidden" />
          </label>
          {status === 'erro' && <button type="button" onClick={() => setTentativa((v) => v + 1)} className="bg-slate-800 text-slate-300 text-sm px-3 rounded-lg">Tentar câmera</button>}
          <button type="button" onClick={onFechar} className="bg-slate-800 text-slate-300 text-sm px-4 py-2.5 rounded-lg">Fechar</button>
        </div>
        <p className="text-center text-xs text-slate-300 mt-3">Enquadre o código inteiro e as margens brancas. A leitura também busca fora da faixa central. Mantenha a câmera firme e afaste um pouco se as barras estiverem desfocadas. Para colar a linha digitável, use o campo do cadastro.</p>
      </div>
    </Dialog>
  );
}

export default ScannerBoleto;
