// Formatadores do Radar de Eventos: dinheiro, local, links e horário no jeito brasileiro.

/** 44.5 -> 'R$ 44,50'; 1234.5 -> 'R$ 1.234,50'; vazio ou inválido -> '—'. */
export function brl(n) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  const [inteiro, centavos] = Math.abs(v).toFixed(2).split('.');
  return `${v < 0 ? '−' : ''}R$ ${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${centavos}`;
}

/** 'Olinda-PE', 'PE (cidade a confirmar)', 'Stuttgart, DE'. */
export function cidadeUf(ev) {
  const cidade = ev?.cidade?.trim() || '';
  const uf = ev?.uf?.trim() || '';
  const pais = (ev?.pais || 'BR').trim();
  if (pais === 'BR') {
    if (cidade) return uf ? `${cidade}-${uf}` : cidade;
    return uf ? `${uf} (cidade a confirmar)` : 'Local a confirmar';
  }
  return cidade ? `${cidade}, ${pais}` : pais;
}

/** '@usuario' ou 'usuario' -> link do Instagram; handle inválido -> null. */
export function instagramUrl(handle) {
  const h = String(handle ?? '').trim().replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(h) ? `https://www.instagram.com/${h}/` : null;
}

/** Só https: e tel: passam (wa.me é https). O resto vira null. */
export function linkSeguro(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === 'https:' || u.protocol === 'tel:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function hora(texto) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(texto ?? ''));
  if (!m) return '';
  const h = Number(m[1]);
  return m[2] === '00' ? `${h}h` : `${h}h${m[2]}`;
}

/** '11h às 20h', '9h30 às 13h', 'a partir das 11h', 'noite' (observação). */
export function horarioTexto(ev) {
  const inicio = hora(ev?.hora_inicio);
  const fim = hora(ev?.hora_fim);
  const obs = ev?.obs_horario?.trim() || '';
  let base = '';
  if (inicio && fim) base = `${inicio} às ${fim}`;
  else if (inicio) base = `a partir das ${inicio}`;
  else if (fim) base = `até ${fim}`;
  return [base, obs].filter(Boolean).join(', ');
}
