import { useEffect, useRef } from 'react';

/** One accessible spinbutton with native touch scroll snapping. */
export function BirthdayWheel({ label, values, value, text, onChange, disabled }: {
  label: string; values: number[]; value: number; text: (value: number) => string;
  onChange: (value: number) => void; disabled: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const index = values.indexOf(value);
  useEffect(() => {
    const element = ref.current;
    if (element && Math.round(element.scrollTop / 44) !== index) element.scrollTop = index * 44;
  }, [index]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const choose = (next: number) => {
    const candidate = values[Math.max(0, Math.min(values.length - 1, next))];
    if (candidate !== undefined && candidate !== value && !disabled) onChange(candidate);
  };
  return <div ref={ref} className="new-birthday-wheel" role="spinbutton" tabIndex={disabled ? -1 : 0}
    aria-label={label} aria-valuemin={values[0]} aria-valuemax={values[values.length - 1]} aria-valuenow={value} aria-valuetext={text(value)} aria-disabled={disabled}
    onKeyDown={event => {
      const offsets: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 };
      const offset = offsets[event.key];
      if (offset !== undefined || event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        choose(event.key === 'Home' ? 0 : event.key === 'End' ? values.length - 1 : index + (offset ?? 0));
      }
    }}
    onScroll={() => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const element = ref.current;
        if (element) choose(Math.round(element.scrollTop / 44));
      }, 100);
    }}>
    {values.map((item, i) => <div key={item} aria-hidden="true" className="new-birthday-wheel-item" data-distance={Math.min(2, Math.abs(i - index))} onClick={() => choose(i)}>{text(item)}</div>)}
  </div>;
}