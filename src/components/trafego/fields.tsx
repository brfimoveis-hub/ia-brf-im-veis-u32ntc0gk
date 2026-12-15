// Campos rotulados reutilizáveis da Central de Tráfego (aba Nicho).
import type { InputHTMLAttributes, SelectHTMLAttributes, ReactNode } from 'react'
import { Input } from '@/components/ui/input'

export function FieldLabeled({
  id,
  label,
  hint,
  children,
}: {
  id: string
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="ctd-field">
      <label htmlFor={id} className="ctd-field-label">
        {label}
      </label>
      {children}
      {hint ? <div className="ctd-note">{hint}</div> : null}
    </div>
  )
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <Input className="ctd-input" {...props} />
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className="ctd-input" {...props} />
}
