import { normalizarBoleto } from './boleto.js';

const erroImagem = 'Não foi possível ler a imagem. Escolha uma foto nítida com todas as barras e margens brancas, na horizontal.';

function mensagemCamera(err) {
  const texto = String(err?.message || err || 'Erro ao iniciar câmera.');
  const causa = String(err?.name) + ' ' + texto;
  if (/NotAllowed|Permission|denied/i.test(causa)) return 'Acesso à câmera bloqueado. Permita a câmera nas configurações do navegador.';
  if (/NotFound/i.test(causa)) return 'Nenhuma câmera encontrada. Use uma imagem ou cole a linha digitável no cadastro.';
  if (/NotReadable|in use/i.test(causa)) return 'Câmera ocupada. Feche outros aplicativos e tente novamente.';
  return texto;
}

export function criarCoordenadorScanner() {
  let fila = Promise.resolve();
  const enfileirar = tarefa => {
    const operacao = fila.then(tarefa);
    fila = operacao.catch(() => undefined);
    return operacao;
  };

  return function abrirSessao(leitor, publicar, entregar) {
    let encerrada = false;
    let entregue = false;
    let modo = 'camera';
    let lanterna = false;
    const camDisponivel = () => !encerrada && modo === 'camera';
    const estado = dados => { if (!encerrada) publicar(dados); };

    const aceitar = texto => {
      if (!camDisponivel() || entregue) return;
      let codigo;
      try { codigo = normalizarBoleto(texto); }
      catch (erro) { estado({ erro: erro.message }); return; }
      entregue = true;
      estado({ status: 'processando' });
      enfileirar(async () => {
        await leitor.liberar();
        if (!encerrada) entregar(codigo);
      }).catch(erro => estado({ status: 'erro', erro: mensagemCamera(erro) }));
    };

    estado({ status: 'iniciando', erro: '', lanterna: false, lanternaDisponivel: false });
    enfileirar(async () => {
      if (!camDisponivel()) return;
      try {
        const lanternaDisponivel = await leitor.iniciar(aceitar, () => !camDisponivel());
        if (camDisponivel() && !entregue) estado({ status: 'escaneando', lanternaDisponivel });
      } catch (erro) {
        if (camDisponivel()) estado({ status: 'erro', erro: mensagemCamera(erro) });
      }
    });

    return {
      alternarLanterna() {
        if (!camDisponivel() || entregue) return;
        return enfileirar(async () => {
          if (!camDisponivel() || entregue) return;
          try {
            if (await leitor.acionarLanterna(!lanterna)) {
              lanterna = !lanterna;
              estado({ lanterna });
            }
          } catch {
            estado({ erro: 'Não foi possível alterar a lanterna nesta câmera.' });
          }
        });
      },
      lerArquivo(arquivo) {
        if (!arquivo || encerrada || entregue || modo === 'arquivo') return;
        modo = 'arquivo';
        lanterna = false;
        estado({ status: 'processando', erro: '', lanterna, lanternaDisponivel: false });
        return enfileirar(async () => {
          let codigo;
          let leuCodigo = false;
          try {
            await leitor.liberar();
            if (encerrada) return;
            const texto = await leitor.lerArquivo(arquivo);
            leuCodigo = true;
            codigo = normalizarBoleto(texto);
          } catch (erro) {
            estado({ status: 'erro', erro: leuCodigo && erro instanceof Error ? erro.message : erroImagem });
          } finally {
            await leitor.liberar();
            modo = 'parada';
          }
          if (codigo && !encerrada) {
            entregue = true;
            entregar(codigo);
          }
        }).catch(() => estado({ status: 'erro', erro: erroImagem }));
      },
      fechar() {
        if (!encerrada) {
          encerrada = true;
          leitor.prepararFechamento();
          return enfileirar(async () => {
            try { await leitor.liberar(); }
            finally { leitor.remover(); }
          }).catch(() => undefined);
        }
      },
    };
  };
}
