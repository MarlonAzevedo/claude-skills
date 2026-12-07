# Prévia de imagens

Mod do Claude Code que mostra no próprio terminal as imagens que você cola, para conferir se colou a certa antes de enviar.

- **No campo de digitação:** ao colar, aparece uma miniatura acima do prompt com o número `#N` do `[Image #N]`. Passe o mouse para ampliar. Apagou o `[Image #N]` do texto, a miniatura some.
- **Na mensagem enviada:** embaixo dela fica a linha `🖼 [Image #N]`; passe o mouse para ver a imagem.

## Requisitos

- Terminal com imagens: Ghostty ou kitty (iTerm2 3.5+ em tela cheia). Dentro do herdr ou tmux também funciona, porque a imagem vai em bytes PNG.
- `wl-paste` (Wayland) para copiar a imagem da área de transferência no momento da colagem: o Claude Code não entrega a imagem a mods antes do envio.
- ImageMagick (`magick`, `identify`) para converter e reduzir.

As imagens ficam em `~/.cache/claude-previa-imagens/`; as prévias das últimas 200 mensagens são lembradas entre sessões.

## Limites

- Arquivo arrastado (em vez de colado) não tem miniatura antes do envio, porque não passa pela área de transferência; a prévia da mensagem enviada funciona.
- Clicar no `[Image #N]` abre o arquivo pelo próprio Claude Code, não pelo mod.

## Instalação

```bash
claude plugin install previa-imagens@claude-mods
```

Testes: `claude plugin test ~/.claude/skills/_mods/previa-imagens`.
