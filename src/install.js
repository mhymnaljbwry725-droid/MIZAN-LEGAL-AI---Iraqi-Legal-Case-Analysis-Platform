/** زر تثبيت التطبيق (PWA) — من الملف الأصلي «زر». يظهر فقط عندما يتيح المتصفح التثبيت. */
const btn = document.getElementById('install-mizan-btn');
let prompt = null;
const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
if (btn && !standalone) {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; btn.style.display = ''; });
  btn.addEventListener('click', async () => {
    if (!prompt) return;
    btn.disabled = true;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    prompt = null;
    if (outcome === 'accepted') btn.style.display = 'none'; else btn.disabled = false;
  });
  window.addEventListener('appinstalled', () => { prompt = null; btn.style.display = 'none'; });
}
