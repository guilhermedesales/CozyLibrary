import { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { copiarPdfParaArmazenamento, salvarImagemCapa, salvarImagemLombada } from '@/utils/armazenamentoLivros';
import { calcularEspessura, ALTURA_PADRAO_LIVRO } from '@/constants/livro';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { Livro } from '@/types/livro';

export function useImportarPdf() {
  const [processando, setProcessando] = useState(false);
  const [arquivoPendente, setArquivoPendente] = useState<{
    caminho: string;
    nome: string;
    titulo: string;
  } | null>(null);
  const adicionarLivro = useBibliotecaStore((s) => s.adicionarLivro);

  async function selecionarArquivo() {
    const resultado = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });

    if (resultado.canceled || !resultado.assets?.[0]) return;

    const arquivo = resultado.assets[0];
    setProcessando(true);

    const caminhoCopiado = await copiarPdfParaArmazenamento(arquivo.uri, arquivo.name);
    const titulo = arquivo.name.replace(/\.pdf$/i, '');

    setArquivoPendente({ caminho: caminhoCopiado, nome: arquivo.name, titulo });
  }

  async function finalizarImportacao(resultado: {
    numeroPaginas: number;
    imagemCapaBase64: string;
    imagemLombadaBase64: string;
    corMedia: string;
  }) {
    if (!arquivoPendente) return;

    const id = `livro-${Date.now()}`;
    const caminhoImagemCapa = await salvarImagemCapa(resultado.imagemCapaBase64, id);
    const caminhoImagemLombada = await salvarImagemLombada(resultado.imagemLombadaBase64, id);

    const novoLivro: Livro = {
      id,
      titulo: arquivoPendente.titulo,
      autor: 'Autor desconhecido',
      corLombada: resultado.corMedia,
      numeroPaginas: resultado.numeroPaginas,
      espessura: calcularEspessura(resultado.numeroPaginas),
      altura: ALTURA_PADRAO_LIVRO,
      caminhoArquivoPdf: arquivoPendente.caminho,
      caminhoImagemCapa,
      caminhoImagemLombada,
      estanteId: 'estante-principal',
    };

    adicionarLivro(novoLivro);
    setArquivoPendente(null);
    setProcessando(false);
  }

  function cancelarImportacao(mensagemErro: string) {
    console.warn('Erro ao importar PDF:', mensagemErro);
    setArquivoPendente(null);
    setProcessando(false);
  }

  return {
    processando,
    arquivoPendente,
    selecionarArquivo,
    finalizarImportacao,
    cancelarImportacao,
  };
}