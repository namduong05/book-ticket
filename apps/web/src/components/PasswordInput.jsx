import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

export function PasswordInput({ id, ...props }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  const label = visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu';

  return (
    <div className="relative">
      <input
        {...props}
        id={id}
        type={visible ? 'text' : 'password'}
        className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2.5 pr-12 text-sm text-[#F3F4F8] focus:border-[#F5B301] focus:outline-none"
      />
      <button
        type="button"
        aria-label={label}
        aria-controls={id}
        title={label}
        onClick={() => setVisible((current) => !current)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-[12px] text-[#9AA3B8] hover:text-[#F3F4F8] focus-visible:outline-2 focus-visible:outline-[#F5B301]"
      >
        <Icon size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
