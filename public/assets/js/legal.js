/* Legal Center: client-side search and category filtering.
   Progressive enhancement — every card is a plain link without this file. */
(function () {
    'use strict';

    var input = document.getElementById('legal-search-input');
    var empty = document.getElementById('legal-empty');
    var chips = Array.prototype.slice.call(document.querySelectorAll('[data-legal-filter]'));
    var groups = Array.prototype.slice.call(document.querySelectorAll('[data-legal-group]'));
    if (!groups.length) return;

    var filter = 'all';

    function apply() {
        var q = (input && input.value || '').trim().toLowerCase();
        var total = 0;

        groups.forEach(function (group) {
            var inGroup = filter === 'all' || group.getAttribute('data-legal-group') === filter;
            var cards = Array.prototype.slice.call(group.querySelectorAll('[data-legal-search]'));
            var shown = 0;

            cards.forEach(function (card) {
                var hit = inGroup && (!q || card.getAttribute('data-legal-search').indexOf(q) !== -1);
                card.hidden = !hit;
                if (hit) shown++;
            });

            group.hidden = shown === 0;
            total += shown;
        });

        if (empty) empty.hidden = total !== 0;
    }

    if (input) {
        input.addEventListener('input', apply);
        // Deep link: /legal?q=loaney
        var preset = new URLSearchParams(location.search).get('q');
        if (preset) input.value = preset;
    }

    chips.forEach(function (chip) {
        chip.addEventListener('click', function () {
            filter = chip.getAttribute('data-legal-filter');
            chips.forEach(function (c) { c.classList.toggle('is-active', c === chip); });
            apply();
        });
    });

    // /legal#data-deletion focuses the search on deletion routes.
    if (location.hash === '#data-deletion' && input) {
        input.value = '';
        input.focus();
    }

    apply();
})();
