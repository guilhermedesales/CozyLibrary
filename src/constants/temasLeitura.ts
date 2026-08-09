import { Feather } from '@expo/vector-icons';
import { TemaLeitura } from '@/types/leitura';

export interface DefinicaoTema {
  rotulo: string;
  corFundo: string;
  corTexto: string;
  corAmostra: string;
  corIconeAmostra: string;
  // Ícone Feather mostrado dentro da amostra do tema, na tela de
  // Aparência — só pra dar uma identidade visual mínima a cada opção
  // em vez de bolinhas de cor "cruas".
  icone: keyof typeof Feather.glyphMap;
  filtroCanvas: string;
  filtroImagens: string;
}

export const TEMAS_LEITURA: Record<TemaLeitura, DefinicaoTema> = {
  papel: {
    rotulo: 'Papel',
    corFundo: '#E4D9BE',
    corTexto: '#3A2A1C',
    corAmostra: '#EDE1C4',
    corIconeAmostra: '#6B4226',
    icone: 'book-open',
    // A página é renderizada com o fundo pintado EXATAMENTE em
    // `corFundo` (ver renderizarPaginaNoCanvas em TelaLeitura), então
    // nenhum filtro é necessário pra bater com o painel inferior.
    filtroCanvas: 'none',
    filtroImagens: 'none',
  },
  claro: {
    rotulo: 'Claro',
    corFundo: '#DCDCDC',
    corTexto: '#1A1A1A',
    corAmostra: '#FFFFFF',
    corIconeAmostra: '#2A1D12',
    icone: 'sun',
    filtroCanvas: 'none',
    filtroImagens: 'none',
  },
  algodao: {
    rotulo: 'Algodão',
    corFundo: '#F2ECE1',
    corTexto: '#2E2A22',
    corAmostra: '#FAF6EE',
    corIconeAmostra: '#5C5346',
    icone: 'cloud',
    filtroCanvas: 'none',
    filtroImagens: 'none',
  },
  sepia: {
    rotulo: 'Sépia',
    corFundo: '#D8C6A8',
    corTexto: '#3A2210',
    corAmostra: '#C9AD7F',
    corIconeAmostra: '#4A2F16',
    icone: 'coffee',
    filtroCanvas: 'none',
    filtroImagens: 'none',
  },
  noturno: {
    rotulo: 'Noturno',
    corFundo: '#151922',
    corTexto: '#D7DEE8',
    corAmostra: '#1D2330',
    corIconeAmostra: '#D7DEE8',
    icone: 'moon',
    // Precisa de inversão de verdade (ver `usaInversaoDeCor` em
    // gerarHtmlLeitor) — igual ao tema escuro, só que com um
    // hue-rotate diferente pra dar um tom azulado em vez de neutro.
    filtroCanvas: 'invert(0.88) hue-rotate(200deg) contrast(0.92)',
    filtroImagens: 'brightness(0.8)',
  },
  escuro: {
    rotulo: 'Escuro',
    corFundo: '#0F0F10',
    corTexto: '#EFE6D8',
    corAmostra: '#1C1C1E',
    corIconeAmostra: '#EFE6D8',
    icone: 'moon',
    // Este é o ÚNICO tipo (junto com "noturno") que ainda precisa de
    // filtro de verdade: não dá pra só pintar o fundo escuro, porque
    // o texto do PDF (preto) ficaria ilegível em cima dele.
    // `invert()` vira o branco em escuro E o texto preto em claro ao
    // mesmo tempo. Por isso, para este tema, a página continua sendo
    // renderizada "normal" e é este filtro que faz o trabalho.
    filtroCanvas: 'invert(0.92) hue-rotate(180deg) contrast(0.9)',
    filtroImagens: 'brightness(0.85)',
  },
};

export const CONFIGURACAO_LEITURA_PADRAO = {
  tema: 'papel' as TemaLeitura,
  brilho: 0.82,
  orientacao: 'auto' as const,
  modoRolagem: 'continuo' as const,
  leituraAutomaticaAtiva: false,
  tipoLeituraAutomatica: 'pular' as const,
  velocidadeLeituraAutomaticaSegundos: 15,
  velocidadeRolagemAutomaticaPxSegundo: 35,
  continuarAutomaticamenteAoAbrir: false,
};

// ---- Velocidade da leitura automática ----
//
// No modo de rolagem CONTÍNUO (tanto "pular página" quanto "rolar
// suave"), a velocidade é ajustada por um slider contínuo (ver
// SliderVelocidadeLeitura) — proporção 0 (🐢 mais devagar) a 1 (🐇
// mais rápido). A conversão pra segundos/px-por-segundo é feita em
// PainelInferiorLeitura porque a direção do mapeamento é invertida
// entre os dois tipos: em "pular", proporção alta = MENOS segundos
// (mais rápido); em "rolar", proporção alta = MAIS pixels/segundo.
export const VELOCIDADE_PULAR_MIN_SEGUNDOS = 5; // mais rápido (🐇)
export const VELOCIDADE_PULAR_MAX_SEGUNDOS = 30; // mais devagar (🐢)
export const VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO = 10; // mais devagar (🐢)
export const VELOCIDADE_ROLAGEM_MAX_PX_SEGUNDO = 80; // mais rápido (🐇)

// No modo de rolagem PAGINADO, não existe slider — "rolar suave" não
// faz sentido (não há scroll) e o slider contínuo de "pular página"
// não se adapta bem à navegação por toque no canto da tela, então aí
// usamos 3 opções fixas (mais previsível pro usuário nesse modo).
export const OPCOES_VELOCIDADE_PULAR_PAGINA_MODO_PAGINADO = [
  { valor: 25, rotulo: 'Lenta' },
  { valor: 15, rotulo: 'Média' },
  { valor: 8, rotulo: 'Rápida' },
];

export const BRILHO_MINIMO = 0.4;
export const BRILHO_MAXIMO = 1;

// Cor da linha finíssima entre páginas — quase imperceptível, só o
// suficiente pra indicar a quebra sem virar um "espaço feio".
export const COR_SEPARADOR_PAGINAS = 'rgba(0,0,0,0.08)';