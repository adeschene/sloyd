/**
 * Materials & prices' Currency (fu 270): the ONE browser-level choice of what every price is in. It LABELS the prices and
 * converts nothing (the note says so). The list is the yards Sloyd's users are likeliest to buy from; a stored code not on it (a
 * later build's) is offered as itself, so a Save keeps it. The value is the dialog's; this draws it.
 */
const SHOP_CURRENCIES: readonly { code: string; name: string }[] = [
  { code: 'USD', name: 'US dollar' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'GBP', name: 'British pound' },
  { code: 'EUR', name: 'Euro' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'NZD', name: 'New Zealand dollar' },
  { code: 'CHF', name: 'Swiss franc' },
  { code: 'SEK', name: 'Swedish krona' },
  { code: 'NOK', name: 'Norwegian krone' },
  { code: 'DKK', name: 'Danish krone' },
  { code: 'JPY', name: 'Japanese yen' },
];

const CURRENCY_READ_FAILED = 'Your saved currency could not be read; showing US dollars. Saving will replace it.';

export function CurrencyPicker({ value, readFailed, onChange }: { value: string; readFailed: boolean; onChange: (code: string) => void }) {
  const listed = SHOP_CURRENCIES.some((c) => c.code === value);
  return (
    <div className="currency-picker">
      <label>Currency
        <select className="input" aria-label="Currency" value={value} onChange={(e) => onChange(e.target.value)}>
          {SHOP_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{`${c.name} (${c.code})`}</option>)}
          {!listed && <option value={value}>{value}</option>}
        </select>
      </label>
      <p className="modal-note">Changing the currency relabels your prices; it does not convert them.</p>
      {readFailed && <p className="field-error" role="status">{CURRENCY_READ_FAILED}</p>}
    </div>
  );
}
