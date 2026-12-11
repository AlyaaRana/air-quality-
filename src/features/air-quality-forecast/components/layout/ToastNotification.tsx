import React from 'react';

export function ToastNotification({ message }: { message: string }) {
  return (
    <div
      role="status"
      className={`fixed left-1/2 bottom-5 -translate-x-1/2 bg-[#EDE8DC] text-[#1B2226] font-extrabold px-4 py-2.5 rounded-xl text-[13px] shadow-xl z-50 transition-all duration-200 pointer-events-none ${message ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
    >
      {message}
    </div>
  );
}
