import React from 'react';

// Very small date-range picker used in Reports.jsx
// Props:
// - mode: 'range' (only supported)
// - selected: { from: Date, to: Date }
// - onSelect: (range) => void
// - className: optional
// - disabled: (date) => boolean

export function Calendar({ mode = 'range', selected = {}, onSelect = () => {}, className = '', disabled = () => false }) {
  // Convert dates to yyyy-mm-dd strings for input[type=date]
  const toInputValue = (d) => {
    if (!d) return '';
    const dt = new Date(d);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const fromVal = toInputValue(selected.from);
  const toVal = toInputValue(selected.to);

  const handleFromChange = (e) => {
    const v = e.target.value;
    const from = v ? new Date(v + 'T00:00:00') : null;
    onSelect({ from, to: selected.to || null });
  };

  const handleToChange = (e) => {
    const v = e.target.value;
    const to = v ? new Date(v + 'T23:59:59') : null;
    onSelect({ from: selected.from || null, to });
  };

  if (mode !== 'range') return null;

  return (
    <div className={`p-3 space-y-2 ${className}`}>
  
  <div className="flex items-center ">
    <label className="w-12 text-sm text-[#053096d8]"
    style={{ fontFamily: "Chillax", fontWeight: 600 }}>From</label>
    <input
      type="date"
      value={fromVal}
      onChange={handleFromChange}
      className="bg-[#F5F5F5] text-[#053096d8] border border-[#053096d8] p-1 rounded flex-1"
      style={{ fontFamily: "Chillax", fontWeight: 400 }}
    />
  </div>

  <div className="flex items-center">
    <label className="w-12 text-sm text-[#053096d8]"
    style={{ fontFamily: "Chillax", fontWeight: 600 }}>To</label>
    <input
      type="date"
      value={toVal}
      onChange={handleToChange}
      className="bg-[#F5F5F5] text-[#053096d8] border border-[#053096d8] p-1 rounded flex-1"
      style={{ fontFamily: "Chillax", fontWeight: 400 }}
    />
  </div>

</div>
  );
}

export default Calendar;
