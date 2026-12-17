import { expect, test } from 'claude-code/testing'

import { parseMode, pickLanguage } from './i18n'

test('o idioma segue a primeira escolha preenchida', () => {
  expect(pickLanguage('auto', 'Pt-br', 'en_US.UTF-8')).toBe('pt-BR')
  expect(pickLanguage('auto', 'português')).toBe('pt-BR')
  expect(pickLanguage('en-US', 'Pt-br')).toBe('en-US')
  expect(pickLanguage('auto', undefined, 'pt_BR.UTF-8')).toBe('pt-BR')
  expect(pickLanguage('auto', 'french', 'pt_BR.UTF-8')).toBe('en-US')
  for (const one of ['es', 'es_MX.UTF-8', 'Español', 'spanish']) expect(pickLanguage('auto', one)).toBe('es')
  expect(pickLanguage('auto', 'estonian')).toBe('en-US')
  expect(pickLanguage(undefined)).toBe('en-US')
})

test('o modo aceita a palavra de cada idioma', () => {
  expect(['embaixo', 'bottom', 'abajo', 'hidden', 'side', '', 'x'].map(parseMode)).toEqual([
    'embaixo', 'embaixo', 'embaixo', 'oculto', 'lateral', 'lateral', 'lateral',
  ])
})
