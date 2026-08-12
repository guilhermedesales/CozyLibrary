// Animações de "abrir" e "fechar" o livro — usadas na transição entre
// o cenário e a tela de leitura, e na volta da leitura pro cenário.
// Depende de meshesPorLivro/livroSelecionadoId (scriptLivros.ts).
//
// A capa (grupoAbertura) e um pequeno leque de páginas (gruposPaginas)
// giram em torno da mesma dobradiça, cada uma até um ângulo diferente
// e com um pequeno atraso entre si — dá a sensação de folhas abrindo
// em leque atrás da capa, em vez de um painel único girando sozinho.

export const SCRIPT_TRANSICAO = `
const DURACAO_ABERTURA_MS = 650;
const DURACAO_FECHAMENTO_MS = 500;
const ANGULO_ABERTURA_CAPA_RAD = -2.35;

// Cada página abre um pouco menos que a capa e com atraso crescente
// (fração de 0 a 1 do tempo total dedicada a "esperar" antes de começar
// a girar) — é isso que cria o efeito de leque/folheado.
const CONFIG_PAGINAS = [
  { fatorAngulo: 0.55, atraso: 0.06 },
  { fatorAngulo: 0.4, atraso: 0.13 },
  { fatorAngulo: 0.28, atraso: 0.2 },
];

function facilitarSaidaCubica(t) {
  return 1 - Math.pow(1 - t, 3);
}
function facilitarEntradaCubica(t) {
  return t * t * t;
}

// Aplica um progresso global (0-1) a um elemento com atraso próprio,
// reescalando o intervalo [atraso, 1] pra [0, 1] antes de aplicar o
// easing — assim cada página só "começa a se mexer" depois do atraso
// dela, mas ainda termina junto com o resto no t=1.
function progressoComAtraso(tGlobal, atraso, facilitador) {
  if (tGlobal <= atraso) return 0;
  const tLocal = (tGlobal - atraso) / (1 - atraso);
  return facilitador(Math.min(tLocal, 1));
}

window.iniciarAnimacaoAbertura = function () {
  const entrada = meshesPorLivro[livroSelecionadoId];
  if (!entrada || !entrada.grupoAbertura) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'aberturaConcluida' }));
    return;
  }

  entrada.gruposPaginas.forEach(({ plano }) => { plano.visible = true; });

  const inicio = performance.now();
  function passo(agora) {
    const tGlobal = Math.min((agora - inicio) / DURACAO_ABERTURA_MS, 1);
    const tCapa = facilitarSaidaCubica(tGlobal);
    entrada.grupoAbertura.rotation.y = ANGULO_ABERTURA_CAPA_RAD * tCapa;

    entrada.gruposPaginas.forEach(({ grupo: grupoPagina }, i) => {
      const config = CONFIG_PAGINAS[i] || CONFIG_PAGINAS[CONFIG_PAGINAS.length - 1];
      const tPagina = progressoComAtraso(tGlobal, config.atraso, facilitarSaidaCubica);
      grupoPagina.rotation.y = ANGULO_ABERTURA_CAPA_RAD * config.fatorAngulo * tPagina;
    });

    if (tGlobal < 1) {
      requestAnimationFrame(passo);
    } else {
      window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'aberturaConcluida' }));
    }
  }
  requestAnimationFrame(passo);
};

// Reverso da abertura — parte do ângulo ATUAL de cada elemento (não
// assume que estão no ângulo máximo, por segurança) e anima de volta
// pra 0 com easing de entrada (começa devagar, acelera — como uma capa
// caindo fechada), avisando o RN quando a cena já está pronta pra ser
// coberta pelo cenário de novo.
window.iniciarAnimacaoFechamento = function () {
  const entrada = meshesPorLivro[livroSelecionadoId];
  if (!entrada || !entrada.grupoAbertura) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'fechamentoConcluido' }));
    return;
  }

  const anguloCapaInicio = entrada.grupoAbertura.rotation.y;
  const angulosPaginasInicio = entrada.gruposPaginas.map(({ grupo: grupoPagina }) => grupoPagina.rotation.y);

  const inicio = performance.now();
  function passo(agora) {
    const tGlobal = Math.min((agora - inicio) / DURACAO_FECHAMENTO_MS, 1);
    const tCapa = facilitarEntradaCubica(tGlobal);
    entrada.grupoAbertura.rotation.y = anguloCapaInicio * (1 - tCapa);

    entrada.gruposPaginas.forEach(({ grupo: grupoPagina }, i) => {
      grupoPagina.rotation.y = angulosPaginasInicio[i] * (1 - tCapa);
    });

    if (tGlobal < 1) {
      requestAnimationFrame(passo);
    } else {
      entrada.gruposPaginas.forEach(({ plano }) => { plano.visible = false; });
      window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'fechamentoConcluido' }));
    }
  }
  requestAnimationFrame(passo);
};
`;