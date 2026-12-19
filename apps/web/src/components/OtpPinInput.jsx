import React, { useRef } from 'react';

export function OtpPinInput({ value = '', onChange, length = 6 }) {
  const inputsRef = useRef([]);
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  const setAt = (index, char) => {
    const next = digits.slice();
    next[index] = char;
    onChange(next.join('').slice(0, length));
  };

  const handleChange = (index, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) {
      setAt(index, '');
      return;
    }
    if (raw.length > 1) {
      onChange(raw.slice(0, length));
      const focusIdx = Math.min(raw.length, length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }
    setAt(index, raw);
    if (index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    inputsRef.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-2.5" onPaste={handlePaste}>
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => { inputsRef.current[i] = el; }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          value={digit}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          aria-label={`OTP digit ${i + 1}`}
          className={`h-12 sm:h-13 w-full text-center text-lg font-black font-mono rounded-2xl bg-[#070f1e] border transition outline-none ${
            digit
              ? 'border-emerald-400 text-emerald-300 ring-2 ring-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.18)]'
              : 'border-slate-700/80 text-white focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20'
          }`}
        />
      ))}
    </div>
  );
}
