import React from 'react';
import Select from './Select';

export default function FilterDropdown({ value, onChange, options, placeholder = 'All', label }) {
  return (
    <Select
      variant="filter"
      highlight={!!value}
      value={value || ''}
      onChange={(e) => onChange(e.target.value || null)}
      aria-label={label || placeholder}
    >
      <option value="">{placeholder}</option>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </Select>
  );
}
