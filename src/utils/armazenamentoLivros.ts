import { Directory, File, Paths } from 'expo-file-system';

const pastaLivros = new Directory(Paths.document, 'livros');
const pastaCapas = new Directory(Paths.document, 'capas');

export async function garantirPastas(): Promise<void> {
  if (!pastaLivros.exists) {
    await pastaLivros.create({ intermediates: true });
  }
  if (!pastaCapas.exists) {
    await pastaCapas.create({ intermediates: true });
  }
}

export async function copiarPdfParaArmazenamento(
  uriOriginal: string,
  nomeArquivo: string
): Promise<string> {
  await garantirPastas();
  const arquivoOrigem = new File(uriOriginal);
  const nomeDestino = `${Date.now()}-${nomeArquivo}`;
  const arquivoDestino = new File(pastaLivros, nomeDestino);
  await arquivoOrigem.copy(arquivoDestino);
  return arquivoDestino.uri;
}

export async function salvarImagemCapa(
  base64: string,
  idLivro: string
): Promise<string> {
  await garantirPastas();
  const dadosLimpos = base64.replace(/^data:image\/\w+;base64,/, '');
  const arquivoCapa = new File(pastaCapas, `${idLivro}.jpg`);
  await arquivoCapa.write(dadosLimpos, { encoding: 'base64' });
  return arquivoCapa.uri;
}

export async function salvarImagemLombada(
  base64: string,
  idLivro: string
): Promise<string> {
  await garantirPastas();
  const dadosLimpos = base64.replace(/^data:image\/\w+;base64,/, '');
  const arquivoLombada = new File(pastaCapas, `${idLivro}-lombada.jpg`);
  await arquivoLombada.write(dadosLimpos, { encoding: 'base64' });
  return arquivoLombada.uri;
}

// Usada na edição manual da lombada: salva com nome versionado (em vez
// de sobrescrever sempre o mesmo arquivo) para forçar o three.js/drei
// a carregar a imagem nova em vez de reaproveitar a textura em cache
// do caminho antigo. Depois de salvar a nova versão, remove o arquivo
// anterior (se informado) para não acumular lixo.
export async function salvarImagemLombadaVersionada(
  base64: string,
  idLivro: string,
  caminhoAnterior?: string
): Promise<string> {
  await garantirPastas();
  const dadosLimpos = base64.replace(/^data:image\/\w+;base64,/, '');
  const arquivoLombada = new File(pastaCapas, `${idLivro}-lombada-${Date.now()}.jpg`);
  await arquivoLombada.write(dadosLimpos, { encoding: 'base64' });

  if (caminhoAnterior) {
    try {
      const arquivoAntigo = new File(caminhoAnterior);
      if (arquivoAntigo.exists) {
        await arquivoAntigo.delete();
      }
    } catch {
      // Falha ao limpar o arquivo antigo não deve impedir a edição de
      // seguir em frente — só sobra um arquivo órfão no storage.
    }
  }

  return arquivoLombada.uri;
}