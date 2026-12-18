import React, { createContext, useContext, useState, cloneElement } from 'react';

const PopoverContext = createContext(null);

export function Popover({ children }) {
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen((v) => !v);
  const close = () => setOpen(false);
  return (
    <PopoverContext.Provider value={{ open, toggle, close }}>
      <div className="relative inline-block">{children}</div>
    </PopoverContext.Provider>
  );
}

export function PopoverTrigger({ children, asChild = false }) {
  const ctx = useContext(PopoverContext);
  if (!ctx) return null;
  const { toggle } = ctx;
  // If asChild is true, clone the passed child and attach onClick
  if (asChild && React.isValidElement(children)) {
    return cloneElement(children, {
      onClick: (e) => {
        if (children.props.onClick) children.props.onClick(e);
        toggle();
      },
    });
  }
  return (
    <button type="button" onClick={toggle} className="px-2 py-1">
      {children}
    </button>
  );
}

export function PopoverContent({ children, className = '', style = {} }) {
  const ctx = useContext(PopoverContext);
  if (!ctx) return null;
  const { open, close } = ctx;
  if (!open) return null;
  return (
    <div className={`absolute z-50 mt-2 ${className}`} style={style} onClick={() => { /* keep open until trigger toggles */ }}>
      <div onMouseLeave={close}>{children}</div>
    </div>
  );
}

export default Popover;


