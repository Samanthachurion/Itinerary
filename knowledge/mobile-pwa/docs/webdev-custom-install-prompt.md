# Your own install button (beforeinstallprompt)

- Source: https://web.dev/articles/customize-install
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

```js
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();          // stop the mini-infobar on mobile
  deferredPrompt = e;          // keep it for later
  showInstallPromotion();
});
buttonInstall.addEventListener('click', async () => {
  hideInstallPromotion();
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;       // can only be used once
});
window.addEventListener('appinstalled', () => { hideInstallPromotion(); deferredPrompt = null; });
// Already installed?
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
```
- `beforeinstallprompt` is not fired on iOS (see installation note); show iOS users the Share → Add to Home Screen steps instead.
