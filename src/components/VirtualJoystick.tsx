import React, { useCallback, useEffect, useRef, useState } from 'react';

export function triggerHaptic(ms = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Silently ignore unsupported vibration contexts
  }
}

interface VirtualJoystickProps {
  axisMode?: 'xy' | 'x';
  accentColor: string;
  size?: number;
  knobSize?: number;
  deadzone?: number;
  label?: string;
  onChange: (x: number, y: number) => void;
}

export function VirtualJoystick({
  axisMode = 'xy',
  accentColor,
  size = 128,
  knobSize = 52,
  deadzone = 0.11,
  label,
  onChange,
}: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [active, setActive] = useState(false);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });

  const maxRadius = (size - knobSize) * 0.5;

  const reset = useCallback(() => {
    pointerIdRef.current = null;
    setActive(false);
    setKnobPos({ x: 0, y: 0 });
    onChangeRef.current(0, 0);
  }, []);

  useEffect(() => {
    const handleBlur = () => reset();
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleBlur);
      onChangeRef.current(0, 0);
    };
  }, [reset]);

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;

      let dx = clientX - cx;
      let dy = axisMode === 'x' ? 0 : clientY - cy;

      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius && dist > 0) {
        const scale = maxRadius / dist;
        dx *= scale;
        dy *= scale;
      }

      setKnobPos({ x: dx, y: dy });

      let nx = maxRadius > 0 ? dx / maxRadius : 0;
      let ny = maxRadius > 0 ? dy / maxRadius : 0;
      const mag = Math.hypot(nx, ny);
      if (mag < deadzone) {
        onChangeRef.current(0, 0);
        return;
      }
      const rescaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
      nx = (nx / mag) * rescaled;
      ny = axisMode === 'x' ? 0 : (ny / mag) * rescaled;
      onChangeRef.current(nx, ny);
    },
    [axisMode, deadzone, maxRadius],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors in synthetic events
    }
    setActive(true);
    triggerHaptic(6);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    reset();
  };

  const height = axisMode === 'x' ? Math.round(knobSize + 18) : size;

  return (
    <div
      ref={baseRef}
      role="slider"
      aria-label={label ?? (axisMode === 'x' ? 'Direção' : 'Mover personagem')}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Math.round((axisMode === 'x' ? knobPos.x : -knobPos.y) / Math.max(1, maxRadius) * 100) / 100}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={reset}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex select-none touch-none items-center justify-center rounded-full border-2 transition-colors"
      style={{
        width: `${size}px`,
        height: `${height}px`,
        background: active ? 'rgba(16, 25, 16, 0.72)' : 'rgba(16, 25, 16, 0.56)',
        borderColor: active ? accentColor : 'rgba(255, 255, 255, 0.28)',
        boxShadow: 'inset 0 2px 10px rgba(0, 0, 0, 0.4)',
        WebkitTouchCallout: 'none',
      }}
    >
      {/* Subtle cross / directional guide ticks */}
      {axisMode === 'xy' ? (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 h-1.5 w-1.5 rounded-full bg-white/40"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2.5 h-1.5 w-1.5 rounded-full bg-white/40"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full bg-white/40"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 h-1.5 w-1.5 rounded-full bg-white/40"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-[58%] w-[58%] rounded-full border border-dashed border-white/15"
          />
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 h-2 w-2 rotate-45 border-b-2 border-l-2 border-white/50"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 h-2 w-2 rotate-45 border-r-2 border-t-2 border-white/50"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none h-0.5 w-[68%] rounded-full bg-white/18"
          />
        </>
      )}

      {/* Draggable analog thumb puck */}
      <div
        aria-hidden="true"
        className="pointer-events-none flex items-center justify-center rounded-full border-2 shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
        style={{
          width: `${knobSize}px`,
          height: `${knobSize}px`,
          transform: `translate3d(${knobPos.x}px, ${knobPos.y}px, 0) scale(${active ? 1.06 : 1})`,
          transition: active ? 'none' : 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)',
          background: active
            ? accentColor
            : 'linear-gradient(145deg, rgba(248, 250, 245, 0.34), rgba(20, 32, 20, 0.85))',
          borderColor: active ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 255, 255, 0.45)',
        }}
      >
        <span
          className="h-3.5 w-3.5 rounded-full"
          style={{ background: active ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.35)' }}
        />
      </div>
    </div>
  );
}

interface TouchButtonProps {
  onPressChange: (pressed: boolean) => void;
  ariaLabel: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  hapticMs?: number;
  children: React.ReactNode;
}

export function TouchButton({
  onPressChange,
  ariaLabel,
  className = '',
  style,
  disabled = false,
  hapticMs = 8,
  children,
}: TouchButtonProps) {
  const pointerIdRef = useRef<number | null>(null);
  const cbRef = useRef(onPressChange);
  cbRef.current = onPressChange;
  const [pressed, setPressed] = useState(false);

  const release = useCallback(() => {
    if (pointerIdRef.current === null && !pressed) return;
    pointerIdRef.current = null;
    setPressed(false);
    cbRef.current(false);
  }, [pressed]);

  useEffect(() => {
    const handleBlur = () => {
      if (pointerIdRef.current !== null) {
        pointerIdRef.current = null;
        setPressed(false);
        cbRef.current(false);
      }
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      if (pointerIdRef.current !== null) {
        pointerIdRef.current = null;
        cbRef.current(false);
      }
    };
  }, []);

  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || pointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    setPressed(true);
    if (hapticMs > 0) triggerHaptic(hapticMs);
    cbRef.current(true);
  };

  const handleEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    pointerIdRef.current = null;
    setPressed(false);
    cbRef.current(false);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      onPointerDown={handleDown}
      onPointerUp={handleEnd}
      onPointerCancel={handleEnd}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className={`select-none touch-none transition-transform duration-75 ${pressed ? 'scale-92 brightness-110' : ''} ${className}`}
      style={{
        ...style,
        WebkitTouchCallout: 'none',
      }}
    >
      {children}
    </button>
  );
}
