import { useEffect } from 'react';
import * as ScreenOrientation from 'expo-screen-orientation';
import { OrientacaoLeitura } from '@/types/leitura';

// Aplica o bloqueio de orientação escolhido. Importante: o unlock só
// acontece quando a tela de leitura é DESMONTADA de verdade (efeito
// separado, sem dependências) — não a cada troca de opção. Antes, o
// cleanup do mesmo efeito rodava (chamando unlockAsync) toda vez que
// `orientacao` mudava, antes de aplicar o novo lock, causando um
// "piscar" visível (desbloqueia, layout ajusta, bloqueia de novo).
export function useOrientacaoLeitura(orientacao: OrientacaoLeitura) {
  useEffect(() => {
    async function aplicar() {
      try {
        if (orientacao === 'retrato') {
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
        } else if (orientacao === 'paisagem') {
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
        } else {
          await ScreenOrientation.unlockAsync();
        }
      } catch (erro) {
        console.warn('Não foi possível ajustar a orientação da tela:', erro);
      }
    }
    aplicar();
  }, [orientacao]);

  useEffect(() => {
    return () => {
      ScreenOrientation.unlockAsync().catch(() => {});
    };
  }, []);
}