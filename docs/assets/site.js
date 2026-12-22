document.querySelectorAll('[data-copy]').forEach((button) => {
  button.addEventListener('click', async () => {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = button.dataset.done;
    } catch {
      button.textContent = button.dataset.fail;
    }
    setTimeout(() => { button.textContent = label; }, 1800);
  });
});
const demo = document.querySelector('video[data-demo]');
if (demo && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  demo.removeAttribute('autoplay');
  demo.pause();
}
