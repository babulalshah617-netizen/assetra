// Blocks form submission when a field holds non-English (non-Latin) letters or digits.
const nonEnglish = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;

document.addEventListener('input', (event) => {
  const field = event.target;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
  const invalid = nonEnglish.test(field.value);
  field.setCustomValidity(invalid ? 'Please type in English only.' : '');
  if (invalid) field.reportValidity();
}, true);
