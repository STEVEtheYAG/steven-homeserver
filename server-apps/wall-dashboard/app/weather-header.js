(() => {
  function init() {
    document.documentElement.classList.add('astral-ui');
    document.body.classList.add('astral-ui');

    const temp = document.getElementById('wxtemp');
    const host = document.getElementById('wx') ||
      temp?.closest('.wx-now')?.parentElement;

    if (!host || host.classList.contains('astral-weather')) return;

    const bounds = host.getBoundingClientRect();

    host.style.setProperty(
      '--weather-width',
      Math.max(250, Math.min(350, bounds.width || 280)) + 'px'
    );

    host.style.setProperty(
      '--weather-height',
      Math.max(96, Math.min(124, bounds.height || 108)) + 'px'
    );

    host.classList.add('astral-weather');
    host.setAttribute('aria-label', 'Open full weather forecast');

    const compact = document.createElement('iframe');
    compact.className = 'astral-weather-frame';
    compact.src = 'weather-card/wall-weather.html?compact=1';
    compact.title = 'Current weather';
    compact.tabIndex = -1;
    host.append(compact);

    const dialog = document.createElement('dialog');
    dialog.id = 'weather-popup';
    dialog.innerHTML = `
      <div class="weather-popup-header">
        <div>
          <h2>Weather</h2>
          <span>Carrum Downs</span>
        </div>
        <button class="weather-close" aria-label="Close weather">×</button>
      </div>
      <iframe title="Interactive forecast"></iframe>
    `;

    document.body.append(dialog);

    function openForecast(event) {
      event?.preventDefault();
      event?.stopImmediatePropagation();
      const frame = dialog.querySelector('iframe');

      if (!frame.getAttribute('src'))
        frame.src = 'weather-card/wall-weather.html';

      if (!dialog.open) dialog.showModal();
    }

    host.addEventListener('click', openForecast, true);

    if (host.tagName !== 'BUTTON') {
      host.tabIndex = 0;
      host.setAttribute('role', 'button');
      host.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') openForecast(e);
      });
    }

    dialog.querySelector('.weather-close').onclick =
      () => dialog.close();
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else init();

  setTimeout(init, 1500);
})();
