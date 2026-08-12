// Cache em memória do conteúdo base64 de PDFs já abertos nesta sessão
// do app. Ler um PDF do disco e converter pra base64 (`File.base64()`)
// é a parte mais cara de abrir a tela de leitura — pra arquivos
// grandes, esse passo sozinho já é perceptível. Reabrir o mesmo livro
// pulando essa leitura é o que faz a segunda abertura parecer quase
// instantânea, mais parecido com o comportamento de outros leitores.
//
// Importante: isso NÃO elimina o custo do pdf.js reprocessar o
// documento dentro da WebView — a WebView é remontada a cada
// navegação pra tela de leitura (ver TelaLeitura), então o parse dos
// metadados/páginas do PDF.js sempre roda de novo. O que este cache
// evita é só a leitura+codificação do arquivo no lado nativo.
//
// Não é persistente entre reinícios do app (assim como o resto do
// estado hoje, ver CONTEXTO.md) e tem um limite pequeno de entradas
// (LRU simples baseado na ordem de inserção do Map) pra não deixar a
// memória crescer sem limite se o usuário abrir vários livros grandes
// na mesma sessão.

const LIMITE_ENTRADAS_CACHE = 3;

const cache = new Map<string, string>();

export function obterBase64PdfCacheado(caminhoArquivo: string): string | null {
  const valor = cache.get(caminhoArquivo);
  if (valor === undefined) return null;
  // Reinsere no fim do Map pra marcar como "usado recentemente" —
  // isso é o que dá o comportamento de LRU na hora de despejar a
  // entrada mais antiga em salvarBase64PdfCache.
  cache.delete(caminhoArquivo);
  cache.set(caminhoArquivo, valor);
  return valor;
}

export function salvarBase64PdfCache(caminhoArquivo: string, base64: string): void {
  cache.delete(caminhoArquivo);
  cache.set(caminhoArquivo, base64);
  while (cache.size > LIMITE_ENTRADAS_CACHE) {
    const chaveMaisAntiga = cache.keys().next().value;
    if (chaveMaisAntiga === undefined) break;
    cache.delete(chaveMaisAntiga);
  }
}

// Usada quando um livro é removido da biblioteca, pra não segurar em
// memória o base64 de um PDF que não existe mais no disco.
export function limparBase64PdfCache(caminhoArquivo: string): void {
  cache.delete(caminhoArquivo);
}