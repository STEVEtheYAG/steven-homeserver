// The family homepage as a page of Home Assistant. Wide screens get the wall, phones get the phone page.
// Lists and the calendar stay with the wall's own server, on the same address as Home Assistant.
const make = (tag, css, props) => { const e = Object.assign(document.createElement(tag), props); e.style.cssText = css; return e; };
// A Send to phone alert opens /family-home?open=shop or ?open=gym, and the phone page goes to that list
const part = () => ({ shop: '#shop', gym: '#gym' })[new URLSearchParams(location.search).get('open')] || '';
class FamilyHome extends HTMLElement {
  connectedCallback() {
    if (this.menu) return;
    // Home Assistant pads its pages for the status bar and the home indicator. Leave out the top so the tabs stay on screen,
    // and run down to the bottom edge, because the tabs already leave room for the home indicator themselves
    this.style.cssText = 'display:flex;flex-direction:column;height:calc(100dvh - var(--safe-area-inset-top, 0px));margin-bottom:calc(0px - var(--safe-area-inset-bottom, 0px));background:#e6e3e8';
    this.menu = make('button', 'display:none;height:48px;flex:none;border:0;background:#fffdf6;color:#1f2a2c;font:600 17px system-ui;text-align:left;padding:0 16px', { textContent: 'Menu' });
    this.menu.onclick = () => this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true }));
    const { protocol, hostname } = location;
    // Only the kitchen screen opens Home Assistant as localhost. It shows the wall and nothing else, so the side menu goes
    if (hostname === 'localhost') window.dispatchEvent(new CustomEvent('hass-kiosk-mode', { detail: { enable: true } }));
    const page = protocol === 'http:'
      ? make('iframe', 'flex:1;width:100%;border:0;display:block', { title: 'Family home', allow: 'microphone; fullscreen', src: `http://${hostname}:8090/${Math.min(innerWidth, innerHeight) < 600 ? 'phone' + part() : '?wall'}` })
      : make('p', 'margin:0;padding:24px;font:500 18px/1.4 system-ui;color:#1f2a2c', { textContent: 'The family pages only open on home wifi, at the home address. Your devices still work from the menu.' });
    this.go = () => { if (/\/phone/.test(page.src) && part()) page.src = page.src.split('#')[0] + part(); };
    addEventListener('location-changed', this.go); this.append(this.menu, page); this.narrow = this.small;
  }
  // On a phone the side menu is hidden, so there has to be a way back to it
  set narrow(v) { this.small = v; if (this.menu) this.menu.style.display = v ? 'block' : 'none'; }
  set hass(_) {} set panel(_) {} set route(_) {}
}
customElements.define('family-home', FamilyHome);
