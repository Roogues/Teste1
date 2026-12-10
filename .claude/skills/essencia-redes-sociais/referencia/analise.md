# Análise do Instagram via Windsor.ai

Conector: `instagram`. Conta: `17841416706589161` (tiagogimenes_acupuntura).
Os campos abaixo foram confirmados com `get_fields` em 2026-12-10. Se algum
falhar, rode `mcp__Windsor_ai__get_fields` de novo — a Meta muda campos com
frequência. Não use campos marcados como "Deprecated".

## Consulta 1 — desempenho por post

`get_data` com `date_preset: "last_30d"` (ou o período pedido) e campos:

```
date, media_id, media_type, media_permalink, media_caption,
media_reach, media_views, media_saved, media_shares,
media_comments_count, media_like_count, media_follows, media_profile_visits
```

Para Reels, acrescente: `media_reel_avg_watch_time`, `media_reel_skip_rate`.
(`media_follows` e `media_profile_visits` não funcionam para Reels.)

## Consulta 2 — visão da conta

```
date, reach, views, accounts_engaged, saves, shares, comments,
reach_followers, reach_non_followers, follower_count
```
E `followers_count` (só o total de hoje, sem histórico). `follower_count`
(novos seguidores por dia) só cobre os últimos 30 dias e não funciona em contas
com menos de 100 seguidores.

## Consulta 3 — comentários (para ler o que as pessoas dizem)

```
date, media_id, comment_text, comment_timestamp, comment_like_count
```
Comentários são o melhor sinal qualitativo de quais temas tocam as pessoas.

## Como interpretar (explique os termos para ele)

- **Alcance (reach):** quantas contas diferentes viram.
- **Salvamentos (saved):** a pessoa guardou para rever — sinal forte de valor.
- **Compartilhamentos (shares):** a pessoa mandou para alguém — sinal de
  identificação.
- **Taxa de salvamento:** salvamentos ÷ alcance. Compare posts entre si; não
  invente "média do mercado".
- **Alcance de não seguidores:** mostra se o conteúdo está chegando a gente nova.
- **Seguidores ganhos pelo post (media_follows):** quais temas atraem público.
- **Taxa de pulo do Reels (skip rate):** % que saiu nos 3 primeiros segundos —
  mede a força do gancho.

Prioridade para esta fase: **salvamentos, compartilhamentos, comentários e
mensagens diretas** valem mais que curtidas, porque indicam conexão com a
mensagem, que é o que está sendo testado.

## Cuidados

- Poucos posts = amostra pequena. Fale em "indício", não em "prova".
- Posts antigos de acupuntura e posts novos de mentoria atraem públicos
  diferentes: compare dentro de cada grupo e identifique o grupo pelo tema.
- Diga se os dados vêm de cache e quão antigos são (campo `cache_age`).
- Mensagens diretas existem nos campos `message_*`, mas são conversas privadas:
  só leia se ele pedir, e nunca cite nomes em relatórios.
