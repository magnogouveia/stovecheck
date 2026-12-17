import type { Language, Mode } from '../types'

const pt = {
  command: 'Mostra os serviços que esta session subiu e os outros que você acompanha',
  modes: { lateral: 'lateral', embaixo: 'embaixo', oculto: 'oculto' } as Record<Mode, string>,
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
    iniciar: 'iniciar',
    renomear: 'renomear',
    abrir: 'abrir no navegador',
    copiar: 'copiar endereço',
    parar: 'parar serviço',
    remover: 'remover da lista',
    editar: 'escolher serviços',
    pronto: 'concluir',
    embaixo: 'mover para baixo',
    expandir: 'abrir painel lateral',
    ocultar: 'ocultar tudo',
  },
}

export type Texts = typeof pt

const en: Texts = {
  command: 'Show the services this session started and the others you follow',
  modes: { lateral: 'side', embaixo: 'bottom', oculto: 'hidden' },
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
    iniciar: 'start',
    renomear: 'rename',
    abrir: 'open in browser',
    copiar: 'copy address',
    parar: 'stop service',
    remover: 'remove from list',
    editar: 'choose services',
    pronto: 'done',
    embaixo: 'move to bottom',
    expandir: 'open side panel',
    ocultar: 'hide all',
  },
}

const es: Texts = {
  command: 'Muestra los servicios que inició esta session y los otros que sigues',
  modes: { lateral: 'lateral', embaixo: 'abajo', oculto: 'oculto' },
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
    iniciar: 'iniciar',
    renomear: 'renombrar',
    abrir: 'abrir en el navegador',
    copiar: 'copiar dirección',
    parar: 'detener servicio',
    remover: 'quitar de la lista',
    editar: 'elegir servicios',
    pronto: 'listo',
    embaixo: 'mover abajo',
    expandir: 'abrir panel lateral',
    ocultar: 'ocultar todo',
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

const MODES: readonly Mode[] = ['lateral', 'embaixo', 'oculto']

export const parseMode = (value: unknown): Mode =>
  MODES.find(one => Object.values(TEXTS).some(texts => texts.modes[one] === value)) ?? 'lateral'
