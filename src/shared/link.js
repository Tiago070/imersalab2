const PROTOCOLOS = ['http:', 'https:', 'mailto:', 'tel:'];

/** Endereço de um link escrito por quem edita o tour, ou '' se não for site, e-mail ou telefone. */
export function linkExterno(v) {
  try {
    const u = new URL(v);
    return PROTOCOLOS.includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
}
