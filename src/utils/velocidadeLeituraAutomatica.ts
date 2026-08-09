import {
  VELOCIDADE_PULAR_MIN_SEGUNDOS,
  VELOCIDADE_PULAR_MAX_SEGUNDOS,
  VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO,
  VELOCIDADE_ROLAGEM_MAX_PX_SEGUNDO,
} from '@/constants/temasLeitura';
import { TipoLeituraAutomatica } from '@/types/leitura';

// ---- Conversão proporção (0-1) <-> velocidade real ----
//
// Extraído de PainelInferiorLeitura pra poder ser reaproveitado pelo
// controle flutuante de leitura automática (ControleFlutuanteLeituraAutomatica)
// sem duplicar a lógica de escala exponencial. Nenhuma mudança de
// comportamento em relação ao que já existia — só mudou de arquivo,
// pra ter uma ÚNICA fonte da verdade usada nos dois lugares (painel
// expandido e controle flutuante), garantindo que "nível 6" signifique
// exatamente a mesma velocidade real nos dois.
//
// Interpolação EXPONENCIAL (escala geométrica/log) em vez de linear:
// cada passo igual de proporção corresponde a uma mudança igual em
// PORCENTAGEM da velocidade, não em segundos brutos — bate com a
// percepção humana (mesmo padrão usado em sliders de velocidade de
// vídeo, zoom, etc).

function clampProporcao(v: number) {
  return Math.min(Math.max(v, 0), 1);
}

export function proporcaoParaSegundosPular(proporcao: number) {
  const p = clampProporcao(proporcao);
  // proporcao 0 -> MAX (mais devagar) | proporcao 1 -> MIN (mais rápido)
  return (
    VELOCIDADE_PULAR_MAX_SEGUNDOS *
    Math.pow(VELOCIDADE_PULAR_MIN_SEGUNDOS / VELOCIDADE_PULAR_MAX_SEGUNDOS, p)
  );
}

export function segundosParaProporcaoPular(segundos: number) {
  const s = Math.min(
    Math.max(segundos, VELOCIDADE_PULAR_MIN_SEGUNDOS),
    VELOCIDADE_PULAR_MAX_SEGUNDOS,
  );
  return clampProporcao(
    Math.log(s / VELOCIDADE_PULAR_MAX_SEGUNDOS) /
      Math.log(VELOCIDADE_PULAR_MIN_SEGUNDOS / VELOCIDADE_PULAR_MAX_SEGUNDOS),
  );
}

export function proporcaoParaVelocidadeRolar(proporcao: number) {
  const p = clampProporcao(proporcao);
  // proporcao 0 -> MIN (mais devagar) | proporcao 1 -> MAX (mais rápido)
  return (
    VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO *
    Math.pow(
      VELOCIDADE_ROLAGEM_MAX_PX_SEGUNDO / VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO,
      p,
    )
  );
}

export function velocidadeParaProporcaoRolar(velocidade: number) {
  const v = Math.min(
    Math.max(velocidade, VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO),
    VELOCIDADE_ROLAGEM_MAX_PX_SEGUNDO,
  );
  return clampProporcao(
    Math.log(v / VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO) /
      Math.log(
        VELOCIDADE_ROLAGEM_MAX_PX_SEGUNDO / VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO,
      ),
  );
}

// Número de níveis discretos usados tanto pelo slider do painel
// quanto pelo controle flutuante — os dois precisam bater pra que o
// nível mostrado num lugar corresponda EXATAMENTE ao valor real
// aplicado no outro.
export const NIVEIS_VELOCIDADE_LEITURA_AUTOMATICA = 10;

export function nivelParaProporcao(
  nivel: number,
  totalNiveis = NIVEIS_VELOCIDADE_LEITURA_AUTOMATICA,
) {
  return (nivel - 1) / (totalNiveis - 1);
}

export function proporcaoParaNivel(
  proporcao: number,
  totalNiveis = NIVEIS_VELOCIDADE_LEITURA_AUTOMATICA,
) {
  return Math.round(clampProporcao(proporcao) * (totalNiveis - 1)) + 1;
}

// Formata o rótulo do nível (ex: "21 px/s" ou "8.0s por página") —
// usado pelo controle flutuante. O slider do painel expandido mantém
// sua própria formatação inline (mesmo cálculo, só que já recebia o
// nível direto do componente de slider); não mexemos nele pra não
// arriscar quebrar algo que já funciona.
export function formatarRotuloVelocidade(
  nivel: number,
  tipoEfetivo: TipoLeituraAutomatica,
) {
  const proporcao = nivelParaProporcao(nivel);
  if (tipoEfetivo === 'rolar') {
    const pxPorSegundo = Math.round(proporcaoParaVelocidadeRolar(proporcao));
    return `${pxPorSegundo} px/s`;
  }
  const segundos = proporcaoParaSegundosPular(proporcao);
  return `${segundos.toFixed(1)}s por página`;
}