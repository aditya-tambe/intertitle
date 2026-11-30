/**
 * Promise-based confirm: const confirm = useConfirm(); if (await confirm({ title, destructive: true })) …
 * ConfirmProvider is mounted once in main.tsx.
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { ConfirmDialog, type ConfirmOptions } from './Dialog'

type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>
const Ctx = createContext<ConfirmFn | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((v: boolean) => void) | null>(null)
  const confirm = useCallback<ConfirmFn>((o) => {
    resolver.current?.(false)
    setOpts(o)
    return new Promise<boolean>((res) => {
      resolver.current = res
    })
  }, [])
  const done = (v: boolean) => {
    resolver.current?.(v)
    resolver.current = null
    setOpts(null)
  }
  return (
    <Ctx.Provider value={confirm}>
      {children}
      <ConfirmDialog open={!!opts} title={opts?.title ?? ''} {...(opts ?? {})} onConfirm={() => done(true)} onCancel={() => done(false)} />
    </Ctx.Provider>
  )
}

// oxlint-disable-next-line react/only-export-components -- hook paired with its provider
export function useConfirm(): ConfirmFn {
  const c = useContext(Ctx)
  if (!c) throw new Error('useConfirm needs <ConfirmProvider>')
  return c
}
