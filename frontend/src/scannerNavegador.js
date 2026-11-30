import { Html5Qrcode, Html5QrcodeSupportedFormats, Html5QrcodeScannerState } from 'html5-qrcode';
import { lerImagemBoleto, observarVideoBoleto } from './leitorBoleto.js';

const CONFIG = { formatsToSupport: [Html5QrcodeSupportedFormats.ITF], useBarCodeDetectorIfSupported: false, verbose: false };
let proximaSessao = 0;

async function aguardarVideo(scanner) {
  // start() resolve antes de play() e da criação do canvas em html5-qrcode 2.3.8.
  for (let tentativa = 0; tentativa < 100; tentativa++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    if (scanner.isScanning) return;
  }
  throw new Error('A câmera abriu, mas o vídeo não iniciou. Tente novamente ou use uma imagem.');
}

export function criarLeitorNavegador(container) {
  const reader = document.createElement('div');
  reader.id = 'boleto-scanner-reader-' + ++proximaSessao;
  reader.style.width = '1280px';
  reader.style.transformOrigin = 'top left';
  container.prepend(reader);

  const ajustar = () => { reader.style.transform = 'scale(' + container.clientWidth / 1280 + ')'; };
  ajustar();
  const observer = new ResizeObserver(ajustar);
  observer.observe(container);

  let scanner;
  let pararLeitura;
  const liberar = async () => {
    pararLeitura?.();
    pararLeitura = null;
    if (!scanner) return;
    const video = reader.querySelector('video');
    const tracks = video?.srcObject?.getTracks() || [];
    try {
      const estado = scanner.getState();
      if (estado === Html5QrcodeScannerState.SCANNING || estado === Html5QrcodeScannerState.PAUSED) {
        await scanner.stop();
      }
    } catch { /* O leitor pode ainda estar inicializando. */ }
    finally { tracks.forEach(track => track.stop()); }
    try { scanner.clear(); }
    catch { reader.replaceChildren(); }
    scanner = null;
  };

  return {
    async iniciar(aceitar, cancelado) {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('A câmera exige HTTPS ou localhost. Use uma imagem ou cole a linha digitável no cadastro.');
      }
      const alvos = [{ facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }];
      let ultimoErro;
      for (let i = 0; i < alvos.length; i++) {
        if (cancelado()) return false;
        scanner = new Html5Qrcode(reader.id, CONFIG);
        try {
          await scanner.start({ facingMode: 'environment' }, {
            fps: 5,
            aspectRatio: 4 / 3,
            videoConstraints: { ...alvos[i], aspectRatio: { ideal: 4 / 3 } },
            qrbox: (width, height) => ({ width: Math.floor(width * 0.94), height: Math.floor(height * 0.3) }),
          }, aceitar, () => undefined);
          await aguardarVideo(scanner);
          if (cancelado()) { await liberar(); return false; }
          pararLeitura = observarVideoBoleto(reader.querySelector('video'), aceitar);
          try { return scanner.getRunningTrackCapabilities().torch === true; }
          catch { return false; }
        } catch (erro) {
          ultimoErro = erro;
          await liberar();
          if (/NotAllowed|Permission|denied/i.test(String(erro?.name) + ' ' + erro)) throw erro;
          if (i === 0 && !cancelado()) {
            const cameras = await Html5Qrcode.getCameras();
            cameras.sort((a, b) => Number(/back|rear|traseir/i.test(b.label)) - Number(/back|rear|traseir/i.test(a.label)));
            alvos.push(...cameras.map(c => ({ deviceId: { exact: c.id }, width: { ideal: 1920 } })));
          }
        }
      }
      throw ultimoErro || new Error('Nenhuma câmera encontrada.');
    },
    async acionarLanterna(ligar) {
      if (!scanner?.isScanning) return false;
      await scanner.applyVideoConstraints({ advanced: [{ torch: ligar }] });
      return true;
    },
    async lerArquivo(arquivo) {
      const codigo = await lerImagemBoleto(arquivo);
      if (codigo) return codigo;
      scanner = new Html5Qrcode(reader.id, CONFIG);
      return scanner.scanFile(arquivo, false);
    },
    prepararFechamento() {
      pararLeitura?.();
      observer.disconnect();
      // O leitor precisa manter suas dimensões enquanto a câmera inicia.
      Object.assign(reader.style, { position: 'fixed', left: '-10000px', top: '0', transform: 'none' });
      reader.setAttribute('aria-hidden', 'true');
      document.body.appendChild(reader);
    },
    liberar,
    remover: () => reader.remove(),
  };
}
