export type Launch = { command: string; cwd: string }

export type Service = {
  id: string
  key: string
  label: string
  defaultLabel: string
  kind: string
  port: number | null
  extraPorts: number
  isWeb: boolean
  isUp: boolean
  uptime: string
  isSettled: boolean
  launch?: Launch
  target: { pid: number; start: string } | { container: string }
}

export type View = { mine: Service[]; others: Service[]; available: Service[] }

export type Mode = 'lateral' | 'embaixo' | 'oculto'

export type Language = 'pt-BR' | 'en-US' | 'es'

declare module 'claude-code' {
  interface PluginState {
    stovecheck: {
      view: Shaped<View>
      isEditing: boolean
      renaming: string
      stopping: string
      confirming: string
      starting: string[]
      mode: Mode
      language: Language
    }
  }
}
