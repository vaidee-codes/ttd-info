// Help centre search: filters the questions on the page as you type.
const input = document.querySelector('[data-help-search]');
const scope = document.querySelector('[data-help-scope]');
if (input && scope) {
  const items = [...scope.querySelectorAll('[data-help-item]')];
  const groups = [...scope.querySelectorAll('[data-help-group]')];
  const empty = scope.querySelector('[data-help-empty]');
  const count = document.querySelector('[data-help-count]');
  const words = value => value.toLowerCase().split(/\s+/).filter(Boolean);
  input.addEventListener('input', () => {
    const query = words(input.value);
    let shown = 0;
    for (const item of items) {
      const text = item.textContent.toLowerCase();
      const match = query.every(word => text.includes(word));
      item.hidden = !match;
      // Open matching answers so the result is visible straight away.
      if (query.length) item.open = match;
      if (match) shown++;
    }
    for (const group of groups) group.hidden = !group.querySelector('[data-help-item]:not([hidden])');
    empty.hidden = shown > 0;
    count.textContent = query.length ? `${shown} answer${shown === 1 ? '' : 's'} found` : '';
    if (!query.length) for (const item of items) item.open = false;
  });
}
