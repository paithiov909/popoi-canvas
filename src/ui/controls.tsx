import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { ChevronDown, X } from 'lucide-react'
export const errorEvent = 'popoi:error'
export function report(error: unknown) {
  window.dispatchEvent(
    new CustomEvent(errorEvent, { detail: error instanceof Error ? error.message : String(error) }),
  )
}
export function run(fn: () => unknown) {
  try {
    Promise.resolve(fn()).catch(report)
  } catch (e) {
    report(e)
  }
}
export function Button({
  label,
  children,
  onClick,
  ...props
}: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      onClick={(e) => run(() => onClick?.(e))}
    >
      {children}
    </button>
  )
}
type FieldProps = {
  label: string
  value: number | string
  onChange: (v: string) => void
  multi?: boolean
  inline?: boolean
  id?: string
  hide?: boolean
  step?: number
}
export function Field({ label, value, onChange, multi, inline, hide, id, step }: FieldProps) {
  const num = typeof value === 'number',
    display = String(num ? Number(value.toFixed(5)) : value)
  const [v, set] = useState(display)
  useEffect(() => set(display), [display])
  const cancel = useRef(false)
  const props = {
    id,
    'aria-label': label,
    value: v,
    onChange: (e: { target: { value: string } }) => set(e.target.value),
    onBlur: () => {
      if (!cancel.current && v !== display && (!num || (v.trim() && Number.isFinite(Number(v)))))
        run(() => onChange(v))
      cancel.current = false
      set(display)
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Escape') {
        cancel.current = true
        e.currentTarget.blur()
        e.stopPropagation()
      }
      if (!e.nativeEvent.isComposing && e.key === 'Enter' && (!multi || e.ctrlKey || e.metaKey))
        e.currentTarget.blur()
    },
  }
  return (
    <label className={inline ? 'inlineField' : 'field'}>
      {!hide && <span>{label}</span>}
      {multi ? (
        <textarea {...props} rows={4} />
      ) : (
        <input {...props} type={num ? 'number' : 'text'} step={step ?? 'any'} />
      )}
    </label>
  )
}
export function NumberField({
  onChange,
  ...props
}: Omit<FieldProps, 'onChange'> & { onChange: (n: number) => void }) {
  return <Field {...props} onChange={(s) => onChange(Number(s))} />
}
export function Select({
  label,
  value,
  options,
  onChange,
  hide,
  id,
}: {
  label: string
  value: string
  options: readonly string[] | Record<string, string>
  onChange: (v: string) => void
  hide?: boolean
  id?: string
}) {
  const list = Array.isArray(options) ? options.map((s) => [s, s]) : Object.entries(options)
  return (
    <label className="field">
      {!hide && <span>{label}</span>}
      <select
        aria-label={label}
        id={id}
        value={value}
        onChange={(e) => run(() => onChange(e.target.value))}
      >
        {list.map(([v, title]) => (
          <option key={v} value={v}>
            {title}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Color({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="color">
      <span>{label}</span>
      <div className="swatch" style={{ background: value }}>
        <input
          aria-label={label + ' ピッカー'}
          type="color"
          value={/^#[a-f0-9]{6}$/i.test(value) ? value : '#000000'}
          onChange={(e) => run(() => onChange(e.target.value))}
        />
      </div>
      <Field hide label={label} value={value} onChange={onChange} />
    </div>
  )
}
export function Check({
  label,
  checked,
  onChange,
  icon,
}: {
  label: string
  checked: boolean
  onChange: (b: boolean) => void
  icon?: ReactNode
}) {
  return (
    <label className="check">
      {icon}
      {label}
      <input
        type="checkbox"
        checked={checked}
        aria-label={label}
        onChange={(e) => run(() => onChange(e.target.checked))}
      />
    </label>
  )
}
export function Section({
  title,
  children,
  open = false,
  action,
}: {
  title: string
  children: ReactNode
  open?: boolean
  action?: ReactNode
}) {
  return (
    <details open={open}>
      <summary>
        <ChevronDown size={14} />
        {title}
        {action}
      </summary>
      {children}
    </details>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal">
        <header>
          <h2>{title}</h2>
          <Button label="閉じる" onClick={close}>
            <X />
          </Button>
        </header>
        {children}
        <div id="modal-error" role="alert" />
      </div>
    </dialog>
  )
}
