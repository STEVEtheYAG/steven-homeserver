(() => {
    let opening = false;

    async function launch(value) {
        if (opening) return;

        let url;

        try {
            url = new URL(value, location.href);

            if (!['http:', 'https:'].includes(url.protocol)) {
                throw new Error('Unsupported link');
            }

            opening = true;

            const response = await fetch(
                'http://127.0.0.1:8102/launch',
                {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({url: url.href})
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || 'Unable to open website');
            }
        } catch (error) {
            const message = 'Website could not open. ' + error.message;

            if (typeof toast === 'function') toast(message, null);
            else alert(message);
        } finally {
            opening = false;
        }
    }

    // Route JavaScript-created windows through the touchscreen launcher.
    window.open = function(url) {
        if (url) launch(url);
        return null;
    };

    // Route external hyperlinks through the launcher.
    document.addEventListener('click', event => {
        const link = event.target.closest?.('a[href]');
        if (!link) return;

        const url = new URL(link.href, location.href);

        if (
            ['http:', 'https:'].includes(url.protocol) &&
            (url.origin !== location.origin || link.target === '_blank')
        ) {
            event.preventDefault();
            event.stopImmediatePropagation();
            launch(url.href);
        }
    }, true);
})();
