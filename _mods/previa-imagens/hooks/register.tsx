// Prévia das imagens coladas.
//   No campo de digitação: ao colar, a imagem é copiada da área de transferência (wl-paste)
//   e aparece em miniatura acima do prompt; com o mouse em cima, grande.
//   Na mensagem enviada: uma linha "🖼 [Image #N]" e a imagem com o mouse em cima.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Previa } from '../types'
import { bandsFile, parseOrder, stackBands } from './bands'

const MAX_GUARDADAS = 200 // mensagens com imagem lembradas entre sessões
const PASTA = '.cache/claude-previa-imagens'

const previas = atom({ plugin: 'previa-imagens', key: 'previas' } as const, {} as Record<string, Previa[]>)
const rascunho = atom({ plugin: 'previa-imagens', key: 'rascunho' } as const, {} as Record<string, Previa>)

let bandOrder: Promise<string[]> | undefined
const copiando = new Set<string>() // números de imagem sendo copiados agora

// A mensagem é achada pelo texto: o mesmo no envio e no desenho.
export const chave = (texto: string) => texto.trim()

// Os números N de cada [Image #N] do texto, na ordem.
export const numeros = (texto: string) => [...new Set([...texto.matchAll(/\[Image #(\d+)\]/g)].map(m => m[1]!))]

// Tamanho em células mantendo a proporção (a célula tem ~2x a altura da largura).
export function tamanho(largura: number, altura: number, maxColunas = 60, maxLinhas = 20): { columns: number; rows: number } {
  let columns = Math.min(maxColunas, Math.max(4, Math.round(largura / 10)))
  let rows = Math.round((columns * altura) / largura / 2)
  if (rows > maxLinhas) {
    rows = maxLinhas
    columns = Math.round((rows * 2 * largura) / altura)
  }
  return { columns: Math.max(1, Math.min(255, columns)), rows: Math.max(1, Math.min(255, rows)) }
}

// Converte em PNG com o ImageMagick o que `origem` (comando sh) escreve em "$1.orig"; devolve as dimensões.
async function salvar($: EngineInterface, origem: string, arquivo: string, stdin?: string): Promise<Previa | undefined> {
  const script = `mkdir -p "$(dirname "$1")" && ${origem} && magick "$1.orig" -resize "1600x1600>" "$1" && rm -f "$1.orig" && identify -format "%w %h" "$1"`
  const r = await $.process.run(['sh', '-c', script, 'sh', arquivo], stdin === undefined ? {} : { stdin })
  const [largura, altura] = r.stdout.trim().split(' ').map(Number)
  if (r.exitCode !== 0 || !largura || !altura) return undefined
  return { arquivo, largura, altura }
}

async function lerMidia($: EngineInterface, id: string): Promise<string | undefined> {
  let b64 = ''
  let offset: number | undefined
  do {
    const r = await $.prompt.media({ id, offset })
    if (r.base64 === undefined) return undefined
    b64 += r.base64
    offset = r.next
  } while (offset !== undefined)
  return b64
}

// Bytes PNG (base64) reduzidos para exibir: dentro de multiplexador (herdr, tmux) o terminal só mostra bytes, não arquivo.
const bytes = new Map<string, string>()
async function png($: EngineInterface, arquivo: string): Promise<string | undefined> {
  if (!bytes.has(arquivo)) {
    const r = await $.process.run(['sh', '-c', 'magick "$1" -strip -resize "640x640>" png:- | base64 -w0', 'sh', arquivo]).catch(() => undefined)
    if (!r || r.exitCode !== 0 || !r.stdout) return undefined
    bytes.set(arquivo, r.stdout.trim())
  }
  return bytes.get(arquivo)
}

const arquivoNovo = async ($: EngineInterface, nome: string) => `${(await $.env.get('HOME')) ?? '/tmp'}/${PASTA}/${await $.clock.now()}-${nome}.png`

// Acerta as miniaturas com o rascunho: copia da área de transferência as imagens novas e esquece as apagadas.
async function sincronizar($: EngineInterface, texto: string) {
  const ns = numeros(texto)
  const atual = await read($, rascunho)
  const sobram = Object.keys(atual).filter(n => !ns.includes(n))
  if (sobram.length) await update($, rascunho, r => Object.fromEntries(Object.entries(r).filter(([n]) => ns.includes(n))))
  for (const n of ns) {
    if (atual[n] || copiando.has(n)) continue
    copiando.add(n)
    try {
      const tipo = '$(wl-paste -l | grep -m1 "^image/")'
      const p = await salvar($, `t=${tipo} && [ -n "$t" ] && wl-paste -t "$t" > "$1.orig"`, await arquivoNovo($, `r${n}`))
      if (p && numeros((await $.prompt.read()).text).includes(n)) await update($, rascunho, r => ({ ...r, [n]: p }))
    } catch {
      // sem miniatura para esta
    } finally {
      copiando.delete(n)
    }
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    const guardadas = (await $.store.get('previas').catch(() => undefined)) as Record<string, Previa[]> | undefined
    if (guardadas && typeof guardadas === 'object') await update($, previas, atual => ({ ...guardadas, ...atual }))
    return r
  })

  on('prompt.edit', async ($, e, next) => {
    const r = await next(e)
    if (r && 'text' in r && typeof r.text === 'string' && (r.text.includes('[Image #') || e.text.includes('[Image #'))) void sincronizar($, r.text).catch(() => {})
    return r
  })

  on('prompt.change', async ($, e, next) => {
    const r = await next(e)
    void sincronizar($, e.text).catch(() => {})
    return r
  })

  on('prompt.submit', async ($, e, next) => {
    const imagens = (e.attachments ?? []).filter(a => a.type === 'image' && a.id)
    if (imagens.length && !e.isMeta) {
      try {
        const lista: Previa[] = []
        for (const [i, a] of imagens.entries()) {
          const b64 = await lerMidia($, a.id!)
          const p = b64 && (await salvar($, 'base64 -d > "$1.orig"', await arquivoNovo($, `${i + 1}`), b64))
          if (p) lista.push(p)
        }
        if (lista.length) {
          const todas = await update($, previas, atual => {
            const novo = { ...atual, [chave(e.text)]: lista }
            const chaves = Object.keys(novo)
            for (const k of chaves.slice(0, Math.max(0, chaves.length - MAX_GUARDADAS))) delete novo[k]
            return novo
          })
          await $.store.set('previas', todas).catch(() => {})
        }
      } catch {
        // sem prévia, o envio segue igual
      }
    }
    return next(e)
  })

  // Miniaturas do rascunho, acima do prompt.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const rest = await next(e)
    if (e.surface !== 'terminal' || e.props.hasSurvey) return rest
    const imgs = (await Promise.all(Object.entries(await read($, rascunho)).map(async ([n, p]) => ({ n, p, b64: await png($, p.arquivo) })))).filter(i => i.b64)
    if (!imgs.length) return rest
    const { Box, Text, Image } = $.ui.resolve(e)
    const linhasGrande = Math.max(4, Math.min(20, e.props.maxRows - 8))
    const mine = (
      <Box key="previa-rascunho" flexDirection="column">
        <Box flexDirection="row" gap={2}>
          {imgs.map(({ n, p, b64 }) => (
            <Box key={`mini${n}`} flexDirection="column">
              <Image source={{ png: b64! }} {...tamanho(p.largura, p.altura, 12, 3)} alt={`[Image #${n}]`} />
              <Text dimColor>{`#${n}`}</Text>
            </Box>
          ))}
          <Text dimColor>passe o mouse para ampliar</Text>
        </Box>
        <Box display="none" hover={{ display: 'flex' }} flexDirection="row" gap={1}>
          {imgs.map(({ n, p, b64 }) => (
            <Image key={`grande${n}`} source={{ png: b64! }} {...tamanho(p.largura, p.altura, Math.floor((e.props.bodyColumns - 2) / imgs.length), linhasGrande)} alt={`[Image #${n}]`} />
          ))}
        </Box>
      </Box>
    )
    return stackBands(rest, 'previa-imagens', mine, 'below', await (bandOrder ??= ordemDasFaixas($).catch(() => [])))
  })

  // Mensagem enviada: a linha e a imagem no hover.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const linha = await next(e)
    if (e.surface !== 'terminal') return linha
    const salvas = (await read($, previas))[chave(e.props.text)]
    if (!salvas?.length) return linha
    const lista = (await Promise.all(salvas.map(async p => ({ ...p, b64: await png($, p.arquivo) })))).filter(p => p.b64)
    if (!lista.length) return linha
    const { Box, Text, Image } = $.ui.resolve(e)
    const ns = numeros(e.props.text)
    const rotulo = (i: number) => `[Image #${ns[i] ?? i + 1}]`
    return (
      <Box key="previa" flexDirection="column">
        {linha}
        <Text dimColor>{lista.map((_, i) => `🖼 ${rotulo(i)}`).join('  ')} · passe o mouse para ver</Text>
        <Box display="none" hover={{ display: 'flex' }} flexDirection="row" gap={1} paddingLeft={2}>
          {lista.map((p, i) => (
            <Image key={`img${i}`} source={{ png: p.b64! }} {...tamanho(p.largura, p.altura)} alt={rotulo(i)} />
          ))}
        </Box>
      </Box>
    )
  })
}

// A ordem das faixas salva pelos mods de faixa; [] em qualquer erro.
async function ordemDasFaixas($: EngineInterface): Promise<string[]> {
  const file = bandsFile(await $.env.get('CLAUDE_CONFIG_DIR'), await $.env.get('HOME'))
  return file && (await $.fs.exists(file)) ? parseOrder(await $.fs.read(file)) : []
}
