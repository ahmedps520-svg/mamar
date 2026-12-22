// Copy text, with a fallback for browsers that refuse the clipboard API, and say so.
import { h, toast } from './kit.js';
import { t } from '../i18n.js';

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0;inset-block-start:0', readonly: true });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* nothing else to try */ }
    ta.remove();
  }
  toast(t('copied'), { kind: 'ok', timeout: 1800 });
}
