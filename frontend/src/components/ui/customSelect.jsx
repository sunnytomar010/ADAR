import React, { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";

const CustomSelect = ({ options, value, onChange, placeholder }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Close dropdown if clicked outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (val) => {
    onChange(val);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative w-52">
      <button
        type="button"
        className={cn(
          "w-full bg-[#F5F5F5] border rounded-lg p-3 text-left text-[#053096d8] focus:outline-none focus:border-[#042063d8] transition-colors duration-300",
          value ? "border-[#053096d8]" : "border-[#053096d8]"
        )}
        onClick={() => setOpen(!open)}
      >
        {value || placeholder}
      </button>

      {open && (
        <ul className="absolute z-10 mt-1 w-full bg-[#F5F5F5] rounded-lg border border-[#053096d8] shadow-lg max-h-60 overflow-auto transition-all duration-300">
          {options.map((opt, index) => (
            <li
              key={opt.value}
              onClick={() => handleSelect(opt.value)}
              className={cn(
                "cursor-pointer px-3 py-2 hover:bg-[#053096d8] hover:text-white transition-colors duration-200",
                "border-b border-[#053096d8] last:border-b-0 rounded-none"
              )}
            >
              {opt.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CustomSelect;
