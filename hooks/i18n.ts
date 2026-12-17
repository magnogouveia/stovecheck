import type { Language, Mode } from '../types'

const pt = {
  command: 'Mostra os serviços que esta session subiu e os outros que você acompanha',
  modes: { side: 'lateral', bottom: 'embaixo', hidden: 'oculto' } as Record<Mode, string>,
  mine: 'Desta session',
  others: 'Outros',
  none: 'nenhum',
  noneYet: 'Nenhum serviço ainda.',
  noService: 'Nenhum serviço.',
  noOther: 'Nenhum outro serviço ativo.',
  pickHint: (icon: string) => `Use ${icon} para escolher o que acompanhar.`,
  down: 'caiu',
  noPort: 'sem porta',
  worker: 'worker',
  confirmStop: 'Parar?',
  yes: 'sim',
  no: 'não',
  copied: (address: string) => `${address} copiado.`,
  notCopied: 'Não foi possível copiar.',
  notOpened: (address: string) => `Não foi possível abrir o navegador. Acesse ${address}.`,
  stopped: (label: string) => `${label} parou.`,
  notStopped: (label: string) => `Não foi possível parar ${label}.`,
  signalSent: (label: string) => `Sinal enviado a ${label}.`,
  processChanged: (label: string) =>
    `${label} já não é o mesmo processo. Nenhum sinal foi enviado.`,
  hidden: 'Serviços ocultos. Use /stovecheck para reabrir.',
  confirmStart: 'Iniciar com este comando?',
  started: (label: string) => `${label} iniciou.`,
  notStarted: (label: string, log: string) => `${label} não iniciou. Veja ${log}`,
  save: 'salvar',
  hints: {
    start: 'iniciar',
    rename: 'renomear',
    open: 'abrir no navegador',
    copy: 'copiar endereço',
    stop: 'parar serviço',
    remove: 'remover da lista',
    edit: 'escolher serviços',
    done: 'concluir',
    bottom: 'mover para baixo',
    expand: 'abrir painel lateral',
    hide: 'ocultar tudo',
  },
}

export type Texts = typeof pt

const en: Texts = {
  command: 'Show the services this session started and the others you follow',
  modes: { side: 'side', bottom: 'bottom', hidden: 'hidden' },
  mine: 'This session',
  others: 'Others',
  none: 'none',
  noneYet: 'No services yet.',
  noService: 'No services.',
  noOther: 'No other service is running.',
  pickHint: icon => `Use ${icon} to choose what to follow.`,
  down: 'down',
  noPort: 'no port',
  worker: 'worker',
  confirmStop: 'Stop?',
  yes: 'yes',
  no: 'no',
  copied: address => `${address} copied.`,
  notCopied: 'Could not copy.',
  notOpened: address => `Could not open the browser. Go to ${address}.`,
  stopped: label => `${label} stopped.`,
  notStopped: label => `Could not stop ${label}.`,
  signalSent: label => `Signal sent to ${label}.`,
  processChanged: label => `${label} is no longer the same process. No signal was sent.`,
  hidden: 'Services hidden. Use /stovecheck to show them again.',
  confirmStart: 'Start with this command?',
  started: label => `${label} started.`,
  notStarted: (label, log) => `${label} did not start. See ${log}`,
  save: 'save',
  hints: {
    start: 'start',
    rename: 'rename',
    open: 'open in browser',
    copy: 'copy address',
    stop: 'stop service',
    remove: 'remove from list',
    edit: 'choose services',
    done: 'done',
    bottom: 'move to bottom',
    expand: 'open side panel',
    hide: 'hide all',
  },
}

const es: Texts = {
  command: 'Muestra los servicios que inició esta session y los otros que sigues',
  modes: { side: 'lateral', bottom: 'abajo', hidden: 'oculto' },
  mine: 'De esta session',
  others: 'Otros',
  none: 'ninguno',
  noneYet: 'Todavía no hay servicios.',
  noService: 'No hay servicios.',
  noOther: 'No hay otros servicios activos.',
  pickHint: icon => `Usa ${icon} para elegir qué seguir.`,
  down: 'caído',
  noPort: 'sin puerto',
  worker: 'worker',
  confirmStop: '¿Detener?',
  yes: 'sí',
  no: 'no',
  copied: address => `${address} copiado.`,
  notCopied: 'No se pudo copiar.',
  notOpened: address => `No se pudo abrir el navegador. Ve a ${address}.`,
  stopped: label => `${label} se detuvo.`,
  notStopped: label => `No se pudo detener ${label}.`,
  signalSent: label => `Señal enviada a ${label}.`,
  processChanged: label => `${label} ya no es el mismo proceso. No se envió ninguna señal.`,
  hidden: 'Servicios ocultos. Usa /stovecheck para volver a mostrarlos.',
  confirmStart: '¿Iniciar con este comando?',
  started: label => `${label} se inició.`,
  notStarted: (label, log) => `${label} no se inició. Mira ${log}`,
  save: 'guardar',
  hints: {
    start: 'iniciar',
    rename: 'renombrar',
    open: 'abrir en el navegador',
    copy: 'copiar dirección',
    stop: 'detener servicio',
    remove: 'quitar de la lista',
    edit: 'elegir servicios',
    done: 'listo',
    bottom: 'mover abajo',
    expand: 'abrir panel lateral',
    hide: 'ocultar todo',
  },
}

export const TEXTS: Record<Language, Texts> = { 'pt-BR': pt, 'en-US': en, es }

export const pickLanguage = (...choices: unknown[]): Language => {
  const chosen = String(
    choices.find(one => typeof one === 'string' && one !== '' && one !== 'auto') ?? '',
  )
  if (/^(pt([-_.]|$)|port)/i.test(chosen)) return 'pt-BR'
  return /^(es([-_.]|$)|espa[nñ]|span|castel)/i.test(chosen) ? 'es' : 'en-US'
}

const MODES: readonly Mode[] = ['side', 'bottom', 'hidden']

export const parseMode = (value: unknown, fallback: Mode): Mode =>
  MODES.find(one => Object.values(TEXTS).some(texts => texts.modes[one] === value)) ?? fallback
