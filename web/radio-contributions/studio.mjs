import {contribution} from './model.mjs';
const byId = id => document.getElementById(id);
const revenue = byId('revenue');
const format = new Intl.NumberFormat('en-CA', {
  style:'currency', currency:'CAD', minimumFractionDigits:2, maximumFractionDigits:5
});
const money = amount => format.format(amount);
const recipients = {
  music:'FACTOR or Musicaction',
  speech:'FACTOR, Musicaction or an eligible spoken word initiative',
  ethnic:'FACTOR, Musicaction or an eligible ethnic programming initiative'
};
const presets = document.querySelectorAll('[data-revenue]');
function render() {
  const value = revenue.valueAsNumber;
  const result = contribution(value);
  revenue.setAttribute('aria-invalid', String(!result));
  byId('error').hidden = !!result;
  byId('receipt').hidden = !result;
  for (const button of presets) button.setAttribute('aria-pressed', String(Number(button.dataset.revenue) === value));
  byId("quick-total").textContent = result ? money(result.total) + " per year" : "";
  if (!result) return;
  for (const key of ['total','community','directed','remaining']) byId(key).textContent = money(result[key]);
  byId('math').textContent = result.excess
    ? '$1,000 plus 0.5% of the '+money(result.excess)+' above the threshold.'
    : 'At or below $1,250,000 the basic rule adds nothing. Try going one dollar over.';
  byId('recipient').textContent = recipients[byId('format').value];
  byId('split').hidden = !result.excess;
  byId('fraction').hidden = result.excess % 40 === 0;
}
for (const button of presets) button.onclick = () => {
  revenue.value = button.dataset.revenue;
  render();
};
revenue.oninput = render;
byId('format').onchange = render;
render();
byId('studio').hidden = false;
