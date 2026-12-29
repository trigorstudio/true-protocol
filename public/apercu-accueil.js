const widgetPreview = document.querySelector('.widget-preview');
window.addEventListener('message', (event) => {
  if (event.source !== widgetPreview.contentWindow || event.origin !== 'null') return;
  const { type, height } = event.data ?? {};
  if (type !== 'true:demo-height' || !Number.isSafeInteger(height) || height <= 0) return;
  widgetPreview.style.setProperty('--widget-preview-height', `${height}px`);
});
