import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={'control ' + className} {...props} />
}

export function Meter({ value, max = 100, label }: { value: number; max?: number; label: string }) {
  return (
    <span
      className="meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <i style={{ width: Math.max(0, Math.min(100, (value / max) * 100)) + '%' }} />
    </span>
  )
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="row">{children}</div>
}
