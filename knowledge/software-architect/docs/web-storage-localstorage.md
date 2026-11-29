# localStorage: how it behaves

- Source: https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API/Using_the_Web_Storage_API
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Keys and values are always strings: store objects with `JSON.stringify()` and read with `JSON.parse()`.
- Methods: `setItem()`, `getItem()`, `removeItem()`, `clear()`.
- Storage can be unavailable or full: private browsing can disable it, and writes can throw
  `QuotaExceededError`. MDN's feature test:
```js
function storageAvailable(type) {
  let storage;
  try {
    storage = window[type];
    const x = "__storage_test__";
    storage.setItem(x, x);
    storage.removeItem(x);
    return true;
  } catch (e) {
    return e instanceof DOMException && e.name === "QuotaExceededError" && storage && storage.length !== 0;
  }
}
```
- The `storage` event fires in *other* tabs of the same origin when one tab changes storage (not in the
  tab that made the change). Properties: `key`, `oldValue`, `newValue`, `url`, `storageArea`.
- Scope is per origin: itineraryit.netlify.app and a deploy-preview URL have separate storage.
