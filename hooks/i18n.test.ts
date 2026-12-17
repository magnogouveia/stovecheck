import { expect, test } from 'claude-code/testing'

import { parseMode, pickLanguage } from './i18n'

test('the language follows the first choice that is set', () => {
  expect(pickLanguage('auto', 'Pt-br', 'en_US.UTF-8')).toBe('pt-BR')
  expect(pickLanguage('auto', 'português')).toBe('pt-BR')
  expect(pickLanguage('en-US', 'Pt-br')).toBe('en-US')
  expect(pickLanguage('auto', undefined, 'pt_BR.UTF-8')).toBe('pt-BR')
  expect(pickLanguage('auto', 'french', 'pt_BR.UTF-8')).toBe('en-US')
  for (const one of ['es', 'es_MX.UTF-8', 'Español', 'spanish']) expect(pickLanguage('auto', one)).toBe('es')
  expect(pickLanguage('auto', 'estonian')).toBe('en-US')
  expect(pickLanguage(undefined)).toBe('en-US')
})

test('the mode accepts the word of each language', () => {
  expect(['embaixo', 'bottom', 'abajo', 'hidden', 'side', '', 'x'].map(one => parseMode(one, 'side'))).toEqual([
    'bottom', 'bottom', 'bottom', 'hidden', 'side', 'side', 'side',
  ])
  expect(['side', '', undefined].map(one => parseMode(one, 'bottom'))).toEqual(['side', 'bottom', 'bottom'])
})
