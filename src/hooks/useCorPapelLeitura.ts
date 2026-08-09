import { useConfiguracaoLeituraStore } from '@/stores/useConfiguracaoLeituraStore';
import { TEMAS_LEITURA, DefinicaoTema } from '@/constants/temasLeitura';

// Escurece uma cor hex multiplicando cada canal RGB por `fator`
// (0 = preto, 1 = cor original). Isso é matematicamente EQUIVALENTE
// ao que o overlay preto semitransparente dentro da WebView
// (`#overlay-brilho`, com `opacity: 1 - brilho`) produz visualmente
// sobre a página: um retângulo preto com opacidade (1 - brilho) por
// cima de uma cor base, misturado normalmente, resulta em
// `base * brilho` (já que preto contribui 0 em cada canal). Usamos a
// mesma fórmula aqui pra garantir que o painel nativo (que não tem
// overlay nenhum, é React Native puro) escureça EXATAMENTE igual à
// página, em qualquer nível de brilho.
function escurecerCor(hex: string, fator: number): string {
  const f = Math.min(1, Math.max(0, fator));
  const numero = hex.replace('#', '');
  const r = parseInt(numero.substring(0, 2), 16);
  const g = parseInt(numero.substring(2, 4), 16);
  const b = parseInt(numero.substring(4, 6), 16);
  const paraHex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return '#' + paraHex(r * f) + paraHex(g * f) + paraHex(b * f);
}

/**
 * Fonte ÚNICA da cor de papel ativa no modo de leitura.
 *
 * - `corPapel`: a cor "pura" do tema (sem considerar brilho). Usar
 *   como valor inicial passado pra dentro da WebView — lá dentro o
 *   próprio overlay de brilho já cuida do escurecimento visual da
 *   página, então não escurecemos essa versão duas vezes.
 * - `corPapelComBrilho`: a mesma cor já escurecida pelo brilho atual.
 *   Usar em QUALQUER superfície nativa (fora da WebView) que deve
 *   parecer a mesma folha de papel — painel inferior, botão de
 *   voltar, etc. — pra bater exatamente com o que aparece na página.
 *
 * Ambas derivam do mesmo `tema` + `brilho` do store — nunca devem ser
 * recalculadas de forma independente em outro componente.
 */
export function useCorPapelLeitura(): DefinicaoTema & {
  corPapel: string;
  corPapelComBrilho: string;
} {
  const tema = useConfiguracaoLeituraStore((s) => s.tema);
  const brilho = useConfiguracaoLeituraStore((s) => s.brilho);
  const definicao = TEMAS_LEITURA[tema];

  return {
    ...definicao,
    corPapel: definicao.corFundo,
    corPapelComBrilho: escurecerCor(definicao.corFundo, brilho),
  };
}