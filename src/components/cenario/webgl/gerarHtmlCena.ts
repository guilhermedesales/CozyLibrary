import { SCRIPT_CENA } from './scriptCena';
import { SCRIPT_TEXTURAS } from './scriptTextura';
import { SCRIPT_LIVROS } from './scriptLivros';
import { SCRIPT_TRANSICAO } from './scriptTransicao';
import { SCRIPT_INTERACAO } from './scriptInteracao';

// Ordem de dependência: cena (base) -> texturas (função pura) -> livros
// (usa cena + texturas) -> transição (usa livros) -> interação (usa
// cena + livros + transição; dispara o loop de animação e o 'pronto'
// por último, garantindo que tudo já esteja definido).
export function gerarHtmlCena(): string {
  const scriptCompleto = [
    SCRIPT_CENA,
    SCRIPT_TEXTURAS,
    SCRIPT_LIVROS,
    SCRIPT_TRANSICAO,
    SCRIPT_INTERACAO,
  ].join('\n');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <style>
    html, body { margin: 0; overflow: hidden; background: #1a1310; touch-action: none; }
    canvas { display: block; }
  </style>
</head>
<body>
  <script>
${scriptCompleto}
  </script>
</body>
</html>
`;
}