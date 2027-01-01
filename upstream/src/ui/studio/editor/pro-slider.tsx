import React, { useRef } from 'react';
import clsx from 'clsx';

type Props = {
  ariaLabel?: string;
  ariaLabelledBy?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  defaultValue?: number;
  centerOrigin?: boolean;
  widthClassName?: string;
  onChange: (value: number) => void;
};

export function ProSlider({
  ariaLabel,
  ariaLabelledBy,
  min,
  max,
  step = 0.01,
  value,
  defaultValue,
  centerOrigin = false,
  widthClassName = 'w-full',
  onChange,
}: Props) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const span = Math.max(0.0001, max - min);
  const ratio = Math.max(0, Math.min(1, (value - min) / span));

  const quantize = (raw: number) => {
    const clamped = Math.max(min, Math.min(max, raw));
    const snapped = Math.round((clamped - min) / step) * step + min;
    const decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
    return Number(Math.max(min, Math.min(max, snapped)).toFixed(decimals));
  };

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const r = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onChange(quantize(min + r * span));
  };

  const onPointerDown = (event: React.PointerEvent) => {
    event.preventDefault();
    updateFromClientX(event.clientX);
    const onMove = (e: PointerEvent) => updateFromClientX(e.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const zeroRatio = centerOrigin ? Math.max(0, Math.min(1, (0 - min) / span)) : 0;
  const fillLeft = centerOrigin ? Math.min(zeroRatio, ratio) * 100 : 0;
  const fillWidth = centerOrigin ? Math.abs(ratio - zeroRatio) * 100 : ratio * 100;

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      tabIndex={0}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={onPointerDown}
      onDoubleClick={() => {
        if (defaultValue !== undefined) {
          onChange(defaultValue);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(quantize(value - step));
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          onChange(quantize(value + step));
        }
      }}
      className={clsx(
        'group relative flex h-20 cursor-pointer items-center select-none focus-visible:outline-hidden',
        widthClassName,
      )}
    >
      {/* Track */}
      <div className="relative h-[3px] w-full rounded-full bg-gray-300/80">
        {centerOrigin && (
          <div
            style={{ left: `${zeroRatio * 100}%` }}
            className="absolute top-1/2 h-8 w-px -translate-1/2 bg-gray-500/70"
          />
        )}
        <div
          style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }}
          className="dark:group-hover:bg-blue-300 absolute inset-y-0 rounded-full bg-blue-600 transition-colors group-hover:bg-blue-700 dark:bg-blue-400"
        />
      </div>
      {/* Thumb */}
      <div
        style={{ left: `${ratio * 100}%` }}
        className="pointer-events-none absolute top-1/2 size-[11px] -translate-1/2 rounded-full border border-blue-700 bg-blue-700 shadow-xs transition-transform group-hover:scale-115 group-focus-visible:ring-2 group-focus-visible:ring-blue-500 dark:border-blue-400 dark:bg-blue-400"
      />
    </div>
  );
}
