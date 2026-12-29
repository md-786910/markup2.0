import React, { useEffect, useId, useRef } from 'react';

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

// Centered dialog. Closes on Escape and backdrop click, moves focus into the
// panel and gives it back on close. With `title` it renders the header and a
// padded body; without, `children` is the whole panel (e.g. ConfirmHost).
export default function Modal({ isOpen, onClose, title, children, size = 'sm', className, labelledBy, maxWidth }) {
  const panelRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose?.();
    };
    document.addEventListener('keydown', onKey);
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous && typeof previous.focus === 'function') previous.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-900/50 animate-fade-in">
    <div
      className="flex min-h-full items-center justify-center px-4 py-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : labelledBy}
        tabIndex={-1}
        className={`bg-white rounded-2xl shadow-xl w-full ${className || maxWidth || SIZE_CLASSES[size] || SIZE_CLASSES['2xl']} outline-none focus-visible:outline-none animate-scale-in`}
      >
        {title ? (
          <>
            <div className="flex items-center justify-between px-6 pb-3 pt-5">
              <h3 id={titleId} className="text-body-lg font-semibold text-gray-900">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="-mr-1.5 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-6 pb-6">{children}</div>
          </>
        ) : children}
      </div>
    </div>
    </div>
  );
}
