setTimeout(function () {
    const observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
            if (mutation.addedNodes.length > 0) {
                mutation.addedNodes.forEach(function (node) {
                    if (node.nodeType === 1) {
                        const selectableTexts = node.querySelectorAll('.selectable-text span');
                        selectableTexts.forEach(function (span) {
                            const text = span.textContent.trim();
                            if (text) {
                                window.top.dispatchEvent(new CustomEvent('WhatsAppLiveNotification', {
                                    detail: { text: text }
                                }));
                            }
                        });
                    }
                });
            }
        });
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
}, 4000);
