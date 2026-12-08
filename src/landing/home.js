import '../styles/base.css';
import '../styles/site.css';
import { initSite } from '../shared/site.js';
import { iniciarVitrine360 } from './vitrine360.js';

initSite();
// Depois que a página já respondeu: a vitrine viva é um enfeite, não pode atrasar nada.
(window.requestIdleCallback ?? ((f) => setTimeout(f, 800)))(() => iniciarVitrine360(document.querySelector('.hero-home__vitrine'), 'campus-ceres'));

// Formulário de contato (Formspree). Sem JavaScript, o envio comum também funciona.
const form = document.querySelector('#form-contato');
const status = document.querySelector('#form-status');
form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  status.className = 'form__status';
  const invalid = [...form.elements].find((el) => el.willValidate && !el.checkValidity());
  if (invalid) {
    const nome = invalid.closest('label')?.querySelector('span')?.textContent ?? 'campo';
    status.textContent =
      invalid.type === 'checkbox' ? 'Para enviar, marque a caixa de consentimento.' : `Confira o campo "${nome}".`;
    status.classList.add('erro');
    invalid.focus();
    return;
  }
  const btn = form.querySelector('button[type=submit]');
  btn.disabled = true;
  status.textContent = 'Enviando…';
  try {
    const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    form.reset();
    status.textContent = 'Mensagem enviada. Obrigado! A resposta vai para o e-mail informado.';
    status.classList.add('ok');
  } catch {
    status.textContent = 'Não foi possível enviar agora. Tente de novo ou escreva para tiagocardoso1357@gmail.com.';
    status.classList.add('erro');
  } finally {
    btn.disabled = false;
  }
});
