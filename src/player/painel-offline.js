/** Download do tour: seção "Usar sem internet" da ajuda do player e bloco "Baixe para visitar" da página do tour. */
import { suportado, baixado, mudouDesdeODownload, estimarTamanho, baixarTour, atualizarApp, apagarTourBaixado } from '../shared/offline.js';

const mb = (bytes) => `${Math.max(1, Math.round(bytes / 1024 / 1024))} MB`;
const data = (ms) => new Date(ms).toLocaleDateString('pt-BR');

/** @param {{ tour: object, secao: HTMLElement }} o secao = onde estão os elementos #offline-*. @returns função que confere de novo a situação */
export async function montarPainelOffline({ tour, secao }) {
  if (!suportado()) return;
  const id = tour.tour.id;
  const el = (nome) => secao.querySelector(`#offline-${nome}`);
  const [texto, barra, baixar, cancelar, apagar] = ['texto', 'barra', 'baixar', 'cancelar', 'apagar'].map(el);
  let ficha = null;
  let controle = null;
  let vr = false;
  secao.hidden = false;

  const mostrar = (mensagem, { botao = '', baixando = false } = {}) => {
    texto.textContent = mensagem;
    baixar.textContent = botao;
    baixar.hidden = !botao || baixando;
    barra.hidden = !baixando;
    cancelar.hidden = !baixando;
    apagar.hidden = !ficha || baixando;
  };

  async function situacao() {
    ficha = await baixado(id);
    if (controle) return;
    if (!ficha) {
      mostrar('Baixe o tour para abrir neste aparelho mesmo sem sinal. Prefira uma rede Wi-Fi.', { botao: 'Baixar este tour' });
      if (!navigator.onLine) return;
      const tamanho = await estimarTamanho(tour, { vr });
      if (tamanho && !ficha && !controle) mostrar(`Baixe o tour para abrir neste aparelho mesmo sem sinal. São cerca de ${mb(tamanho)}: prefira uma rede Wi-Fi.`, { botao: 'Baixar este tour' });
      return;
    }
    const pronto = `Baixado em ${data(ficha.feitoEm)} (${mb(ficha.bytes)}). Este tour abre sem internet, no mesmo endereço.${ficha.faltaram ? ` Arquivos que não puderam ser baixados: ${ficha.faltaram}.` : ''} Vídeos precisam de internet.`;
    mostrar(pronto);
    if (navigator.onLine && (await mudouDesdeODownload(id)) && !controle) mostrar(`O tour mudou desde o download, em ${data(ficha.feitoEm)}.`, { botao: 'Atualizar o tour baixado' });
  }

  baixar.addEventListener('click', async () => {
    controle = new AbortController();
    mostrar('Preparando o download…', { baixando: true });
    barra.removeAttribute('value');
    cancelar.focus();
    let falha = '';
    let ultimoAviso = 0;
    try {
      await baixarTour(id, {
        vr,
        sinal: controle.signal,
        progresso: (feitos, total, bytes) => {
          barra.max = total;
          barra.value = feitos;
          // O texto é lido em voz alta pelo leitor de tela: muda a cada 10%, não a cada arquivo.
          const parte = Math.floor((feitos / total) * 10);
          if (feitos && parte === ultimoAviso) return;
          ultimoAviso = parte;
          texto.textContent = `Baixando: ${parte * 10}% (${mb(bytes)}). Deixe esta página aberta.`;
        },
      });
    } catch (err) {
      if (!controle.signal.aborted) console.error(err);
      falha = controle.signal.aborted ? 'Download interrompido.' : err.cause ? err.message : 'Não foi possível baixar agora.';
    }
    controle = null;
    const tinhaFoco = document.activeElement === cancelar;
    await situacao();
    if (falha) mostrar(`${falha} O que já chegou fica guardado, e o download continua de onde parou.`, { botao: 'Continuar o download' });
    if (tinhaFoco) (baixar.hidden ? apagar : baixar).focus();
  });
  cancelar.addEventListener('click', () => controle?.abort());
  apagar.addEventListener('click', async () => {
    await apagarTourBaixado(id);
    await situacao();
    baixar.focus();
  });

  vr = (await navigator.xr?.isSessionSupported?.('immersive-vr').catch(() => false)) ?? false;
  ficha = await baixado(id);
  // Mantém o player baixado na versão do site, para não quebrar quando a internet faltar.
  if (ficha && navigator.onLine) atualizarApp().catch(() => {});
  return () => controle || situacao();
}
