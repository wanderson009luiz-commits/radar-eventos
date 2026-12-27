// Filtros de conteúdo do Radar de Eventos: o que nunca entra (moto, curso, fora de escopo).
// Só conta palavra inteira: "automotivo", "motor" e "motorsport" nunca são derrubados.

export const LISTAS = Object.freeze({
  moto: Object.freeze([
    'moto', 'motos', 'motofest', 'motoclube', 'motociclista', 'motociclistas', 'motociclismo',
    'motocross', 'motocicleta', 'motocicletas', 'motoqueiro', 'motoqueiros', 'scooter', 'harley', 'lambreta', 'lambretas',
    'lambrettas', 'mobiletes', 'motoweek', 'motovelocidade', 'motorbike', 'motorbikes', 'vespa', 'vespas', 'cinquentinha',
    'cinquentinhas', 'ciclomotor', 'ciclomotores', 'yamaha', 'yamahas',
  ]),
  curso: Object.freeze([
    'curso', 'cursos', 'minicurso', 'minicursos', 'turma', 'turmas', 'matricula', 'matriculas',
    'formacao', 'capacitacao', 'treinamento', 'treinamentos', 'workshop', 'workshops', 'masterclass',
    'aula', 'aulas',
  ]),
  fora_de_escopo: Object.freeze([
    'caminhao', 'caminhoes', 'onibus', 'trator', 'tratores', 'kart', 'karts', 'karting',
    'agricola', 'agricolas', 'automobilismo', 'truck', 'trucks', 'truckfest', 'truckshow', 'carreteiros',
  ]),
});

// A ordem das chaves de LISTAS é a precedência: moto, depois curso, depois fora de escopo.
const CONJUNTOS = Object.entries(LISTAS).map(([motivo, lista]) => [motivo, new Set(lista)]);

/** Sem acento, minúsculo, só letras e números separados por espaço simples. Não-texto vira ''. */
export function normalizar(texto) {
  if (typeof texto !== 'string') return '';
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function palavras(texto) {
  const n = normalizar(texto);
  return n ? n.split(' ') : [];
}

/** { proibido, motivo } com motivo 'moto' | 'curso' | 'fora_de_escopo' | null. */
export function conteudoProibido(texto) {
  const ps = palavras(texto);
  for (const [motivo, conjunto] of CONJUNTOS) {
    if (ps.some((p) => conjunto.has(p))) return { proibido: true, motivo };
  }
  return { proibido: false, motivo: null };
}
