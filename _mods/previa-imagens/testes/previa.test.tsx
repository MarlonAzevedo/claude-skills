import { expect, test } from 'claude-code/testing'

import { numeros, tamanho } from '../hooks/register'

const MSG = (text: string) =>
  ({
    plugin: 'previa-imagens',
    component: 'UserMessage',
    surface: 'terminal',
    props: { text, origin: { kind: 'composer' }, isExpanded: false },
  }) as const

// Responde ao magick | base64 que gera os bytes da imagem.
const PROCESSO = { value: { exitCode: 0, stdout: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABAQMAAAAl21bKAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAADUExURf8AABniCTcAAAAHdElNRQfqDAcOMBoLlqV/AAAAJXRFWHRkYXRlOmNyZWF0ZQAyMDI2LTEyLTA3VDE0OjQ4OjI2KzAwOjAwTQpzYQAAACV0RVh0ZGF0ZTptb2RpZnkAMjAyNi0xMi0wN1QxNDo0ODoyNiswMDowMDxXy90AAAAodEVYdGRhdGU6dGltZXN0YW1wADIwMjYtMTItMDdUMTQ6NDg6MjYrMDA6MDBrQuoCAAAACklEQVQI12NgAAAAAgAB4iG8MwAAAABJRU5ErkJggg==', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }

const GUARDADA = { 'olha isso [Image #1]': [{ arquivo: '/tmp/x.png', largura: 800, altura: 400 }] }

test('mensagem com imagem ganha a linha e o cartão escondido', async ($, on) => {
  on('state.get', () => ({ value: { value: GUARDADA, version: 1 } }))
  on('process.run', () => PROCESSO)
  const ui = await $.ui.mount(MSG(' olha isso [Image #1] '))
  expect((await ui.find({ type: 'Text', text: /passe o mouse/ }))?.text).toContain('[Image #1]')
  expect(await ui.find({ type: 'Image' })).toBeTruthy()
  await ui.unmount()
})

test('mensagem sem imagem fica como a engine desenha', async ($, on) => {
  on('state.get', () => ({ value: { value: GUARDADA, version: 1 } }))
  const ui = await $.ui.mount(MSG('outra mensagem'))
  expect(await ui.find({ type: 'Text', text: /passe o mouse/ })).toBeFalsy()
  expect(await ui.find({ type: 'Image' })).toBeFalsy()
  await ui.unmount()
})

test('tamanho mantém a proporção e respeita os limites', () => {
  expect(tamanho(800, 400)).toEqual({ columns: 60, rows: 15 })
  expect(tamanho(400, 2000).rows).toBe(20)
  expect(tamanho(10, 10).columns).toBeGreaterThanOrEqual(1)
})

test('legenda usa o número real da imagem, não a posição', async ($, on) => {
  on('state.get', () => ({ value: { value: { 'veja [Image #3]': GUARDADA['olha isso [Image #1]'] }, version: 1 } }))
  on('process.run', () => PROCESSO)
  const ui = await $.ui.mount(MSG('veja [Image #3]'))
  expect((await ui.find({ type: 'Text', text: /passe o mouse/ }))?.text).toContain('[Image #3]')
  await ui.unmount()
})

test('números das imagens no rascunho, sem repetir', () => {
  expect(numeros('a [Image #3] b [Image #10] [Image #3]')).toEqual(['3', '10'])
  expect(numeros('sem imagem')).toEqual([])
})

const BANDA = {
  plugin: 'previa-imagens',
  component: 'AbovePrompt',
  surface: 'terminal',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 30, bodyColumns: 100, scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

test('rascunho com imagem mostra a miniatura acima do prompt', async ($, on) => {
  on('state.get', (_, e) => ({ value: e.key === 'rascunho' ? { value: { '3': { arquivo: '/tmp/x.png', largura: 800, altura: 400 } }, version: 1 } : undefined }))
  on('fs.exists', () => ({ value: false }))
  on('process.run', () => PROCESSO)
  const ui = await $.ui.mount(BANDA)
  expect((await ui.find({ type: 'Text', text: /#3/ }))?.text).toBe('#3')
  expect(await ui.find({ type: 'Image' })).toBeTruthy()
  await ui.unmount()
})

test('rascunho vazio não desenha nada', async ($, on) => {
  on('fs.exists', () => ({ value: false }))
  const ui = await $.ui.mount(BANDA)
  expect(await ui.find({ type: 'Image' })).toBeFalsy()
  await ui.unmount()
})

test('imagem vai em bytes PNG, que o herdr/tmux repassam (arquivo não aparece)', async ($, on) => {
  on('state.get', () => ({ value: { value: GUARDADA, version: 1 } }))
  on('process.run', () => PROCESSO)
  const ui = await $.ui.mount(MSG('olha isso [Image #1]'))
  const img = (await ui.find({ type: 'Image' })) as { props?: { source?: Record<string, unknown> } } | undefined
  expect(img?.props?.source).toEqual({ png: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABAQMAAAAl21bKAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAADUExURf8AABniCTcAAAAHdElNRQfqDAcOMBoLlqV/AAAAJXRFWHRkYXRlOmNyZWF0ZQAyMDI2LTEyLTA3VDE0OjQ4OjI2KzAwOjAwTQpzYQAAACV0RVh0ZGF0ZTptb2RpZnkAMjAyNi0xMi0wN1QxNDo0ODoyNiswMDowMDxXy90AAAAodEVYdGRhdGU6dGltZXN0YW1wADIwMjYtMTItMDdUMTQ6NDg6MjYrMDA6MDBrQuoCAAAACklEQVQI12NgAAAAAgAB4iG8MwAAAABJRU5ErkJggg==' })
  await ui.unmount()
})
