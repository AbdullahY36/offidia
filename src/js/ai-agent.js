// ---- AI 에이전트: 도구 · 권한 · 실행 (Claude Code · Codex처럼) ------------------------------------
// 채팅(ai-chat-panel.js의 aiRun)은 한 번 묻고 끝나지 않고 되풀이한다: 모델이 도구를 부르면 여기서 실행해 결과를 돌려주고,
// 모델이 도구 없이 답할 때까지(또는 AI_MAX_STEPS번) 다시 묻는다.
// · 읽기 도구(list_pages · search_pages · read_page)는 묻지 않고 실행한다.
// · 쓰기 도구는 문서를 바꾸므로 먼저 사용자에게 묻는다(승인 카드: 허용 · 이 대화에서 모두 허용 · 거부). 권한 모드는 대화마다:
//   ask(편집 전 묻기, 기본) · auto(묻지 않고 실행) · read(읽기만: 쓰기 도구를 모델에 주지 않는다).
//   보기 모드에서는 auto여도 묻는다(허용하면 편집 모드로 바꾼다).
// · 쓰기 하나 = commit 하나 = 실행 취소 한 번(aiCommit: 도중에 실패하면 되돌린다). 잠긴 페이지 · 템플릿은 바꾸지 않는다.
//   데이터베이스(만들기 · 속성 · 행 · 보기) 도구는 ai-agent-db.js가 더한다(DB 모듈 뒤에 읽힌다).
// · 도구는 prep(인자)로 먼저 확인하고 미리보기를 만든 뒤, 허용되면 apply()로 바꾼다. 묻는 동안 문서가 바뀌었을 수 있어
//   허용된 뒤에 prep을 한 번 더 부른다.
// · 모델이 쓴 Markdown의 바깥 이미지 · 동영상 · 임베드 · 북마크 썸네일은 사용자가 이 대화에 직접 적었거나 문서에 이미 있는
//   주소일 때만 그대로 두고 나머지는 링크로 바꾼다(페이지 글에 숨은 지시가 노트 내용을 바깥 주소로 실어 보내지 못하게).
const AI_MAX_STEPS = 25 // 질문 하나에 모델을 부르는 최대 횟수
const AI_RESULT_CHARS = 60000 // 도구 결과 하나의 글자 상한
const AI_READ_CHARS = 30000 // read_page 한 번에 돌려주는 블록 Markdown의 글자 상한(넘으면 next_offset)
const AI_PERMS = ['ask', 'auto', 'read']
const aiErr = (msg) => Object.assign(new Error(msg), { aiTool: true })
/** 바꾸기 하나 = 실행 취소 한 번. 도중에 실패하면 반쯤 바뀐 문서를 남기지 않고 되돌린 뒤 오류를 다시 던진다 */
function aiCommit(fn) {
  let err = null
  commit(() => { try { fn() } catch (e) { err = e } })
  if (err) { undo(); S.redo.pop(); dbCacheClear(); throw err }
}

// ---- 도우미 ----
const aiLivePage = (id) => {
  const p = pageById(str(id))
  if (p) return p
  throw aiErr(isTrashed(str(id)) ? `Page ${id} is in the trash.` : `No page with id ${JSON.stringify(str(id))}. Use list_pages or search_pages to find page ids.`)
}
const aiPageKind = (p) => (p.db ? 'database' : isRowPage(p) ? 'row' : 'page')
const aiPath = (p) => pathHint(p)
const aiHiddenIds = () => tplEditIds() // 템플릿 편집용 페이지는 목록 · 검색에 넣지 않는다
/** 쓸 수 있는 페이지(블록을 바꿀 페이지). 못 쓰면 모델이 읽을 까닭을 던진다 */
function aiEditablePage(id, { title = false } = {}) {
  const p = aiLivePage(id)
  if (p.tpl) throw aiErr('This page is a database template; the assistant cannot change templates.')
  if (pageLocked(p)) throw aiErr(`Page "${titleOf(p)}" is locked. Ask the user to unlock it first.`)
  if (p.db && !title) throw aiErr(`Page "${titleOf(p)}" is a database, which has no blocks. Use add_database_rows, update_database_rows, delete_database_rows, update_database_properties or update_database_views.`)
  return p
}
/** 블록 하나의 Markdown(목록 · 들여쓰기 없이 그 블록만) */
function aiBlockMd(b) {
  let md = ''
  try { md = blocksToMarkdown([{ ...b, indent: 0 }]).trim() } catch { md = '' }
  if (!md) { const t = blockPlain(b).trim(); md = t || `(${b.type} block)` }
  return md
}
const aiClip = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s)
const aiQuote = (p) => `“${aiClip(titleOf(p), 40)}”`
const aiStrs = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : [])
const aiUrlRe = /https?:\/\/[^\s<>()"'`\]]+/gi
/** 그대로 둘 바깥 주소: 이 대화에서 사용자가 적은 주소와 문서에 이미 있는 이미지 · 미디어 주소 */
function aiAllowedUrls(chat) {
  const set = new Set()
  for (const m of (chat && chat.messages) || []) if (m.role === 'user') for (const u of str(m.content).match(aiUrlRe) || []) set.add(u.replace(/[.,;:!?]+$/, ''))
  for (const p of S.doc.pages) for (const b of p.blocks || []) for (const u of [b.src, b.url, b.thumb]) if (typeof u === 'string' && /^https?:/i.test(u)) set.add(u)
  return set
}
/** 모델이 쓴 Markdown → 블록. 허락하지 않은 바깥 미디어는 링크 문단으로 바꾼다 */
function aiMdBlocks(md, ctx) {
  const list = mdToBlocks(str(md), { join: true })
  let allowed = null
  for (const b of list) {
    if (b.type !== 'image' && !MEDIA_TYPES.has(b.type)) continue
    const urls = [b.src, b.url, b.thumb].filter((u) => typeof u === 'string' && /^https?:/i.test(u))
    if (!allowed) allowed = aiAllowedUrls(ctx && ctx.chat)
    if (urls.every((u) => allowed.has(u))) continue
    const href = safeHref(str(b.src) || str(b.url)), label = htmlToText(b.caption || '') || str(b.title) || str(b.name) || href || tt('링크')
    for (const k of Object.keys(b)) if (k !== 'id' && k !== 'indent') delete b[k]
    b.type = 'p'
    b.html = href ? `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>` : escapeHtml(label)
  }
  return list
}
const aiNoTouch = (b) => b.type === 'database' || b.type === 'synced' // 지우면 딸린 데이터베이스 · 동기화 사본이 떨어져 나간다
/** commit 안에서: 그 페이지의 수정 시각(touched는 보고 있는 페이지만 고친다) */
const aiStamp = (p) => { p.updated = nowIso() }
/** 페이지를 부모 아래 마지막에 넣을 자리(addPage와 같다) */
function aiPageSlot(parentId) {
  const pages = S.doc.pages
  if (!parentId) return pages.length
  const desc = pageDescendants(parentId), last = desc.length ? desc[desc.length - 1] : pageById(parentId)
  return pages.indexOf(last) + 1
}
const aiIcon = (v) => { const s = str(v).trim(); return s && s.length <= 16 && /\p{Extended_Pictographic}/u.test(s) && !/[<>"'\s]/.test(s) ? s : '' }

// ---- 도구 ----
// read: run(args, ctx) → 결과 객체. write: prep(args, ctx) → { title, target, note?, old?, blocks?, apply() → 결과, done(결과) → 요약 }
const AI_TOOLS = [
  {
    name: 'list_pages', label: tt('페이지 목록 보기'), icon: 'list',
    description: 'List pages in the workspace (titles, ids and tree position). Without parent_id it lists all pages except database rows; pass a database id as parent_id to list its rows. Use query to filter by title.',
    parameters: { type: 'object', properties: {
      query: { type: 'string', description: 'Only pages whose title contains every word of this text (case-insensitive).' },
      parent_id: { type: 'string', description: 'Only direct children of this page. Use "root" for top-level pages.' },
      limit: { type: 'integer', description: 'Maximum pages to return (default 100, max 300).' } } },
    run(a) {
      const hidden = aiHiddenIds(), terms = str(a.query).toLowerCase().split(/\s+/).filter(Boolean)
      const parent = str(a.parent_id)
      if (parent && parent !== 'root') aiLivePage(parent)
      const limit = Math.max(1, Math.min(300, Math.floor(Number(a.limit)) || 100))
      const all = S.doc.pages.filter((p) => !p.tpl && !hidden.has(p.id)
        && (parent ? (parent === 'root' ? !p.parent : p.parent === parent) : !isRowPage(p))
        && terms.every((t) => (p.title || '').toLowerCase().includes(t)))
      const pages = all.slice(0, limit).map((p) => ({ id: p.id, title: p.title || '', kind: aiPageKind(p), parent_id: p.parent || null, path: aiPath(p) || undefined,
        children: childPages(p.id).length || undefined, locked: pageLocked(p) || undefined }))
      return { total: all.length, pages, ...(all.length > limit ? { truncated: true } : null), current_page_id: pageById(S.pageId) ? S.pageId : null }
    },
    done: (r) => tt('페이지 목록 보기 · {n}개', { n: r.total }),
  },
  {
    name: 'search_pages', label: tt('페이지 검색'), icon: 'search',
    description: 'Full-text search over page titles and contents. Returns matching pages with the ids and text of matching blocks.',
    parameters: { type: 'object', required: ['query'], properties: {
      query: { type: 'string', description: 'Words to find; a page matches when it contains every word.' },
      limit: { type: 'integer', description: 'Maximum pages to return (default 20, max 50).' } } },
    run(a) {
      const terms = str(a.query).toLowerCase().split(/\s+/).filter(Boolean)
      if (!terms.length) throw aiErr('query is empty.')
      const hidden = aiHiddenIds(), limit = Math.max(1, Math.min(50, Math.floor(Number(a.limit)) || 20))
      const hits = []
      for (const p of S.doc.pages) {
        if (p.tpl || hidden.has(p.id)) continue
        const title = (p.title || '').toLowerCase()
        const blocks = [...(p.blocks || []).map((b) => ({ id: b.id, text: blockPlain(b) })), ...(isRowPage(p) ? [{ id: undefined, text: rowSearchText(p).trim() }] : [])].filter((b) => b.text.trim())
        const body = blocks.map((b) => b.text.toLowerCase()).join('\n')
        if (!terms.every((t) => title.includes(t) || body.includes(t))) continue
        const score = terms.filter((t) => title.includes(t)).length * 10 + terms.reduce((n, t) => n + (body.split(t).length - 1), 0)
        const matches = blocks.filter((b) => terms.some((t) => b.text.toLowerCase().includes(t))).slice(0, 3).map((b) => {
          const low = b.text.toLowerCase(), at = Math.max(0, Math.min(...terms.map((t) => { const k = low.indexOf(t); return k < 0 ? Infinity : k })) - 60)
          return { block_id: b.id, text: (at ? '…' : '') + aiClip(b.text.slice(at).replace(/\s+/g, ' '), 200) }
        })
        hits.push({ score, r: { id: p.id, title: p.title || '', kind: aiPageKind(p), path: aiPath(p) || undefined, matches } })
      }
      hits.sort((x, y) => y.score - x.score)
      return { total: hits.length, results: hits.slice(0, limit).map((h) => h.r) }
    },
    done: (r, a) => tt('“{query}” 검색 · 페이지 {n}개', { query: aiClip(str(a.query), 30), n: r.total }),
  },
  {
    name: 'read_page', label: tt('페이지 읽기'), icon: 'file-text',
    description: 'Read one page. Returns its blocks in order, each with its id, type, indent level and Markdown; you need block ids to update, insert after or delete blocks. For a database it returns its properties, views and rows with their values; for a database row also its property values. Long results come in parts: call again with offset = next_offset.',
    parameters: { type: 'object', required: ['page_id'], properties: {
      page_id: { type: 'string' },
      offset: { type: 'integer', description: 'Index of the first block (or database row) to return (default 0).' } } },
    run(a) {
      const p = aiLivePage(a.page_id)
      const head = { id: p.id, title: p.title || '', icon: iconText(p.icon) || undefined, kind: aiPageKind(p), parent_id: p.parent || null, path: aiPath(p) || undefined,
        locked: pageLocked(p) || undefined, updated: p.updated || p.created || undefined,
        child_pages: childPages(p.id).filter((c) => !c.tpl).slice(0, 50).map((c) => ({ id: c.id, title: c.title || '' })) }
      if (p.db) return { ...head, ...aiDbInfo(p, a.offset) } // 속성 · 보기 · 행 값(ai-agent-db.js)
      if (isRowPage(p)) { head.database_id = p.parent; head.values = aiRowInfo(dbPageOf(p.parent), p).values }
      const blocks = p.blocks || [], from = Math.max(0, Math.floor(Number(a.offset)) || 0)
      const out = []
      let used = 0, i = from
      for (; i < blocks.length; i++) {
        const b = blocks[i], md = aiBlockMd(b)
        if (out.length && used + md.length > AI_READ_CHARS) break
        used += md.length
        out.push({ id: b.id, type: b.type, ...(indentOf(b) ? { indent: indentOf(b) } : null), md: aiClip(md, AI_READ_CHARS) })
      }
      return { ...head, block_count: blocks.length, blocks: out, ...(i < blocks.length ? { next_offset: i } : null) }
    },
    done: (r) => tt('{title} 읽음', { title: aiClip(`“${r.title || tt('제목 없음')}”`, 44) }),
    page: (r) => r.id,
  },
  {
    name: 'create_page', label: tt('새 페이지 만들기'), icon: 'plus', write: true,
    description: 'Create a new page with Markdown content. Without parent_id it becomes a top-level page.',
    parameters: { type: 'object', required: ['title'], properties: {
      title: { type: 'string' },
      markdown: { type: 'string', description: 'Page body in Markdown (do not repeat the title as a heading).' },
      parent_id: { type: 'string', description: 'Create it as a sub-page of this page.' },
      icon: { type: 'string', description: 'Optional single emoji.' } } },
    prep(a, ctx) {
      const title = str(a.title).trim().slice(0, 300)
      const parent = str(a.parent_id) && str(a.parent_id) !== 'root' ? aiLivePage(a.parent_id) : null
      if (parent && parent.db) throw aiErr('Creating database rows is not supported yet; choose a normal page as parent_id.')
      if (parent && parent.tpl) throw aiErr('Cannot create pages inside a template.')
      const blocks = str(a.markdown).trim() ? aiMdBlocks(a.markdown, ctx) : []
      return {
        title: tt('새 페이지 만들기'), target: `“${aiClip(title || tt('제목 없음'), 60)}” · ` + (parent ? tt('{page} 아래', { page: aiQuote(parent) }) : tt('맨 위', null, 'place')), blocks,
        apply() {
          const np = newPage(title, parent ? parent.id : null)
          if (blocks.length) np.blocks = cloneJson(blocks)
          const icon = aiIcon(a.icon)
          if (icon) np.icon = icon
          np.updated = np.created
          aiCommit(() => {
            S.doc.pages.splice(aiPageSlot(parent && parent.id), 0, np)
            if (parent) { S.expanded.add(parent.id); lsSet(expandKey(), [...S.expanded]) }
          })
          return { ok: true, page_id: np.id, title: np.title, block_count: np.blocks.length }
        },
        done: (r) => tt('페이지 만듦 · {title}', { title: `“${aiClip(r.title || tt('제목 없음'), 40)}”` }),
        page: (r) => r.page_id,
      }
    },
  },
  {
    name: 'insert_blocks', label: tt('블록 추가'), icon: 'list-plus', write: true,
    description: 'Insert Markdown content into a page as new blocks: right after a block (and its nested children) or at the start or end of the page.',
    parameters: { type: 'object', required: ['page_id', 'markdown'], properties: {
      page_id: { type: 'string' },
      markdown: { type: 'string' },
      after_block_id: { type: 'string', description: 'Insert after this block. The new blocks get its indent level.' },
      position: { type: 'string', enum: ['start', 'end'], description: 'Where to insert when after_block_id is not given (default end).' } } },
    prep(a, ctx) {
      const p = aiEditablePage(a.page_id)
      const list = aiMdBlocks(a.markdown, ctx)
      if (!list.length) throw aiErr('markdown is empty.')
      const after = str(a.after_block_id)
      const i = after ? blockIndex(after, p) : -1
      if (after && i < 0) throw aiErr(`No block ${after} on page "${titleOf(p)}". Read the page again to get current block ids.`)
      const where = i >= 0 ? tt('{block} 뒤', { block: aiClip(`“${blockPlain(p.blocks[i]).trim() || p.blocks[i].type}”`, 32) }) : a.position === 'start' ? tt('맨 앞', null, 'place') : tt('맨 끝', null, 'place')
      return {
        title: tt('블록 추가'), target: `${aiQuote(p)} · ${where}`, blocks: list,
        apply() {
          const blocks = p.blocks, base = i >= 0 ? indentOf(blocks[i]) : 0
          const add = cloneJson(list)
          for (const b of add) setIndent(b, indentOf(b) + base)
          const blank = blocks.length === 1 && blocks[0].type === 'p' && !blockPlain(blocks[0]).trim() // 빈 새 페이지: 빈 문단을 바꾼다
          aiCommit(() => {
            if (blank && i < 0) blocks.splice(0, 1, ...add)
            else blocks.splice(i >= 0 ? subtreeEnd(blocks, i) : a.position === 'start' ? 0 : blocks.length, 0, ...add)
            aiStamp(p)
          })
          return { ok: true, page_id: p.id, inserted: add.length, block_ids: add.slice(0, 50).map((b) => b.id) }
        },
        done: (r) => tt('{page}에 블록 {n}개 추가', { page: aiQuote(p), n: r.inserted }),
        page: () => p.id,
      }
    },
  },
  {
    name: 'update_block', label: tt('블록 고치기'), icon: 'pencil', write: true,
    description: 'Replace one block with new Markdown (its nested children are kept). The Markdown may turn into several blocks; the first keeps the block id. Use this for targeted edits.',
    parameters: { type: 'object', required: ['page_id', 'block_id', 'markdown'], properties: {
      page_id: { type: 'string' }, block_id: { type: 'string' }, markdown: { type: 'string' } } },
    prep(a, ctx) {
      const p = aiEditablePage(a.page_id), i = blockIndex(str(a.block_id), p)
      if (i < 0) throw aiErr(`No block ${str(a.block_id)} on page "${titleOf(p)}". Read the page again to get current block ids.`)
      const old = p.blocks[i]
      if (aiNoTouch(old) || (BLOCK_DEFS[old.type] || {}).container) throw aiErr(`A ${old.type} block cannot be changed by the assistant. Ask the user to change it.`)
      const list = aiMdBlocks(a.markdown, ctx)
      if (!list.length) throw aiErr('markdown is empty. Use delete_blocks to remove a block.')
      return {
        title: tt('블록 고치기'), target: aiQuote(p), old: [old], blocks: list,
        apply() {
          const cur = p.blocks[i], base = indentOf(cur), add = cloneJson(list)
          for (const b of add) setIndent(b, indentOf(b) + base)
          add[0].id = cur.id // 댓글 · 블록 링크가 그대로 붙어 있게
          if (add[0].type === cur.type && cur.color) add[0].color = cur.color
          aiCommit(() => { p.blocks.splice(i, 1, ...add); aiStamp(p) })
          return { ok: true, page_id: p.id, block_ids: add.slice(0, 50).map((b) => b.id) }
        },
        done: () => tt('{page}의 블록 고침', { page: aiQuote(p) }),
        page: () => p.id,
      }
    },
  },
  {
    name: 'replace_page_content', label: tt('페이지 내용 전체 바꾸기'), icon: 'file-pen-line', write: true,
    description: 'Replace the whole body of a page with new Markdown (rewrite, translate or restructure a page). Blocks Markdown cannot express (files, embeds, buttons…) are lost, so prefer update_block for small edits.',
    parameters: { type: 'object', required: ['page_id', 'markdown'], properties: { page_id: { type: 'string' }, markdown: { type: 'string' } } },
    prep(a, ctx) {
      const p = aiEditablePage(a.page_id)
      if (p.blocks.some(aiNoTouch)) throw aiErr(`Page "${titleOf(p)}" contains inline databases or synced blocks, which would be lost. Edit it block by block instead.`)
      const list = aiMdBlocks(a.markdown, ctx)
      return {
        title: tt('페이지 내용 전체 바꾸기'), target: aiQuote(p), note: tt('블록 {from}개 → {to}개', { from: p.blocks.length, to: Math.max(1, list.length) }), old: p.blocks.slice(0, 200), blocks: list,
        apply() {
          const add = list.length ? cloneJson(list) : [newBlock('p')]
          aiCommit(() => { p.blocks = add; aiStamp(p) })
          return { ok: true, page_id: p.id, block_count: add.length }
        },
        done: (r) => tt('{page} 내용 바꿈 · 블록 {n}개', { page: aiQuote(p), n: r.block_count }),
        page: () => p.id,
      }
    },
  },
  {
    name: 'delete_blocks', label: tt('블록 삭제'), icon: 'eraser', write: true,
    description: 'Delete blocks from a page. By default a block\'s nested children are deleted with it.',
    parameters: { type: 'object', required: ['page_id', 'block_ids'], properties: {
      page_id: { type: 'string' }, block_ids: { type: 'array', items: { type: 'string' } },
      with_children: { type: 'boolean', description: 'Also delete nested children (default true). If false they move up a level.' } } },
    prep(a) {
      const p = aiEditablePage(a.page_id), ids = aiStrs(a.block_ids), kids = a.with_children !== false
      if (!ids.length) throw aiErr('block_ids is empty.')
      const missing = ids.filter((id) => blockIndex(id, p) < 0)
      if (missing.length) throw aiErr(`No block(s) ${missing.join(', ')} on page "${titleOf(p)}". Read the page again to get current block ids.`)
      const doomed = new Set()
      for (const id of ids) { const i = blockIndex(id, p); for (let j = i, end = kids ? subtreeEnd(p.blocks, i) : i + 1; j < end; j++) doomed.add(p.blocks[j].id) }
      const gone = p.blocks.filter((b) => doomed.has(b.id))
      const bad = gone.find(aiNoTouch)
      if (bad) throw aiErr(`A ${bad.type} block cannot be deleted by the assistant. Ask the user to delete it.`)
      return {
        title: tt('블록 삭제'), target: aiQuote(p), note: tt('블록 {n}개', { n: gone.length }), old: gone,
        apply() {
          aiCommit(() => {
            if (!kids) for (const id of ids) { const i = blockIndex(id, p); if (i < 0) continue; for (let j = i + 1, end = subtreeEnd(p.blocks, i); j < end; j++) setIndent(p.blocks[j], indentOf(p.blocks[j]) - 1) }
            p.blocks = p.blocks.filter((b) => !doomed.has(b.id))
            if (!p.blocks.length) p.blocks.push(newBlock('p'))
            aiStamp(p)
          })
          return { ok: true, page_id: p.id, deleted: doomed.size }
        },
        done: (r) => tt('{page}에서 블록 {n}개 삭제', { page: aiQuote(p), n: r.deleted }),
        page: () => p.id,
      }
    },
  },
  {
    name: 'update_page', label: tt('페이지 이름 · 아이콘 바꾸기'), icon: 'type', write: true,
    description: 'Rename a page or change its icon (works for databases too).',
    parameters: { type: 'object', required: ['page_id'], properties: {
      page_id: { type: 'string' }, title: { type: 'string' }, icon: { type: 'string', description: 'A single emoji, or "" to remove the icon.' } } },
    prep(a) {
      const p = aiEditablePage(a.page_id, { title: true })
      const title = typeof a.title === 'string' ? a.title.trim().slice(0, 300) : null
      const icon = typeof a.icon === 'string' ? aiIcon(a.icon) : null
      if (typeof a.icon === 'string' && a.icon.trim() && !icon) throw aiErr('icon must be a single emoji.')
      if (title == null && icon == null) throw aiErr('Give a title or an icon.')
      const was = titleOf(p)
      return {
        title: tt('페이지 이름 · 아이콘 바꾸기'), target: `“${aiClip(was, 40)}”` + (title != null && title !== p.title ? ` → “${aiClip(title || tt('제목 없음'), 40)}”` : '') + (icon != null ? ' · ' + tt('아이콘 {icon}', { icon: icon || tt('없음') }) : ''),
        apply() {
          aiCommit(() => { if (title != null) p.title = title; if (icon != null) p.icon = icon; aiStamp(p) })
          return { ok: true, page_id: p.id, title: p.title }
        },
        done: (r) => (title != null && title !== was ? tt('페이지 이름 바꿈 · “{from}” → “{to}”', { from: aiClip(was, 30), to: aiClip(r.title || tt('제목 없음'), 30) }) : tt('{page} 아이콘 바꿈', { page: aiQuote(p) })),
        page: () => p.id,
      }
    },
  },
  {
    name: 'move_page', label: tt('페이지 옮기기'), icon: 'move-right', write: true,
    description: 'Move a page (with its sub-pages) under another page or to the top level, optionally right after one of the new parent\'s child pages. Database rows stay in their database.',
    parameters: { type: 'object', required: ['page_id'], properties: {
      page_id: { type: 'string' },
      parent_id: { type: 'string', description: 'New parent page id, or "root" for the top level. Can be left out when after_page_id is given.' },
      after_page_id: { type: 'string', description: 'Place it right after this sibling page (default: last).' } } },
    prep(a) {
      const p = aiLivePage(a.page_id)
      if (p.tpl) throw aiErr('Cannot move a template.')
      if (isRowPage(p)) throw aiErr('This page is a database row; rows stay in their database. Use add_database_rows / delete_database_rows to move data.')
      if (p.db && p.parent && (pageById(p.parent).blocks || []).some((b) => b.type === 'database' && b.db === p.id)) throw aiErr(`Database "${titleOf(p)}" is shown inline on its parent page and moves with that block. Ask the user to move it.`)
      const after = str(a.after_page_id) ? aiLivePage(a.after_page_id) : null
      const pid = str(a.parent_id) || (after ? after.parent || 'root' : '')
      if (!pid) throw aiErr('Give parent_id (a page id, or "root" for the top level).')
      const parent = pid === 'root' ? null : aiLivePage(pid)
      if (parent && (parent.id === p.id || pageDescendants(p.id).some((d) => d.id === parent.id))) throw aiErr('Cannot move a page inside itself or its own sub-pages.')
      if (parent && parent.db) throw aiErr('Cannot move a page into a database (it would become a row). Use add_database_rows instead.')
      if (parent && parent.tpl) throw aiErr('Cannot move a page into a template.')
      if (after && (after.id === p.id || (after.parent || null) !== (parent ? parent.id : null))) throw aiErr('after_page_id must be another child page of the new parent.')
      const from = p.parent ? pageById(p.parent) : null
      return {
        title: tt('페이지 옮기기'), target: `${aiQuote(p)} · ${from ? aiQuote(from) : tt('맨 위', null, 'place')} → ${parent ? tt('{page} 아래', { page: aiQuote(parent) }) : tt('맨 위', null, 'place')}` + (after ? ' · ' + tt('{page} 다음', { page: aiQuote(after) }) : ''),
        apply() {
          aiCommit(() => {
            const pages = S.doc.pages
            pages.splice(pages.indexOf(p), 1)
            p.parent = parent ? parent.id : null
            const sibs = pages.filter((q) => (q.parent || null) === p.parent)
            pages.splice(after ? pages.indexOf(after) + 1 : sibs.length ? pages.indexOf(sibs[sibs.length - 1]) + 1 : parent ? pages.indexOf(parent) + 1 : pages.length, 0, p)
            if (parent) { S.expanded.add(parent.id); lsSet(expandKey(), [...S.expanded]) }
            dbCacheClear()
          })
          return { ok: true, page_id: p.id, parent_id: p.parent }
        },
        done: () => (parent ? tt('{page}을(를) {parent} 아래로 옮김', { page: aiQuote(p), parent: aiQuote(parent) }) : tt('{page}을(를) 맨 위로 옮김', { page: aiQuote(p) })),
        page: () => p.id,
      }
    },
  },
  {
    name: 'delete_page', label: tt('페이지를 휴지통으로'), icon: 'trash-2', write: true,
    description: 'Move a page and its sub-pages to the trash (the user can restore it from the trash).',
    parameters: { type: 'object', required: ['page_id'], properties: { page_id: { type: 'string' } } },
    prep(a) {
      const p = aiLivePage(a.page_id)
      if (p.tpl) throw aiErr('Cannot delete a template.')
      if (pageLocked(p)) throw aiErr(`Page "${titleOf(p)}" is locked. Ask the user to unlock it first.`)
      const n = pageDescendants(p.id).length
      return {
        title: tt('페이지를 휴지통으로'), target: aiQuote(p) + (n ? ' · ' + tt('하위 페이지 {n}개 포함', { n }) : ''),
        apply() {
          const e = trashPage(p.id)
          if (!e) throw aiErr('Could not move the page to the trash.')
          return { ok: true, page_id: p.id, trashed_pages: e.pages.length }
        },
        done: () => tt('{page}을(를) 휴지통으로 옮김', { page: aiQuote(p) }),
      }
    },
  },
]
const AI_TOOL = Object.fromEntries(AI_TOOLS.map((t) => [t.name, t]))
/** 도구를 더한다(ai-agent-db.js). 순서대로 모델에 보인다 */
function aiAddTools(list) { for (const t of list) { AI_TOOLS.push(t); AI_TOOL[t.name] = t } }
const aiToolIcon = (name) => (AI_TOOL[name] && AI_TOOL[name].icon) || 'sparkles'
/** 모델에 줄 도구 목록. read 모드면 읽기 도구만 */
function aiToolSpecs(perm) {
  return AI_TOOLS.filter((t) => perm !== 'read' || !t.write).map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))
}

// ---- 실행 ----
const aiResultText = (r) => { const s = JSON.stringify(r); return s.length > AI_RESULT_CHARS ? s.slice(0, AI_RESULT_CHARS) + '…(truncated)' : s }
/** 도구 호출 하나를 실행한다. ask(미리보기) → Promise<{ kind: 'allow'|'always'|'deny'|'stop', feedback? }>는 묻기가 필요할 때 부른다.
 *  돌려주는 값: { status: 'done'|'error'|'denied'|'stopped', result(모델에 돌려줄 것), summary(화면), detail?, page?, feedback? } */
async function aiExecTool(call, { chat, perm, ask, signal = null }) {
  const name = str(call && call.function && call.function.name), def = AI_TOOL[name]
  const fail = (msg) => ({ status: 'error', result: { ok: false, error: msg }, summary: tt('{tool} 실패', { tool: def ? def.label : name || tt('도구') }), detail: msg })
  if (!def) return fail(`Unknown tool ${JSON.stringify(name)}.`)
  let args = {}
  const raw = str(call.function.arguments).trim()
  if (raw) { try { args = JSON.parse(raw) } catch { return fail('The tool arguments are not valid JSON.') } }
  if (!isObj(args)) args = {}
  const ctx = { chat }
  try {
    if (!def.write) {
      const r = def.run(args, ctx)
      return { status: 'done', result: r, summary: def.done ? def.done(r, args) : name, page: def.page ? def.page(r) : undefined }
    }
    if (perm === 'read') return fail('This chat is read-only. The user can allow edits from the permission button under the message box.')
    let plan = def.prep(args, ctx)
    if (perm !== 'auto' || S.mode !== 'edit') {
      const d = await ask({ name, icon: def.icon, title: plan.title, target: plan.target, note: plan.note, old: plan.old, blocks: plan.blocks, view: S.mode !== 'edit' })
      if (d.kind === 'stop') return { status: 'stopped', summary: `${plan.title} · ${plan.target}`, result: { ok: false, error: 'The user stopped the assistant before answering. Nothing was changed.' } }
      if (d.kind === 'deny') {
        const fb = str(d.feedback).trim()
        return { status: 'denied', feedback: fb || undefined, summary: `${plan.title} · ${plan.target}`,
          result: { ok: false, denied: true, message: 'The user denied this action. Do not retry it.' + (fb ? ' The user said: ' + fb : ' Stop and wait for the user.') } }
      }
      if (S.mode !== 'edit') {
        await enterEdit()
        if (signal && signal.aborted) return { status: 'stopped', summary: `${plan.title} · ${plan.target}`, result: { ok: false, error: 'The user stopped the assistant. Nothing was changed.' } }
        if (S.mode !== 'edit') return fail('Edit mode is off and could not be turned on, so nothing was changed.')
      }
      plan = def.prep(args, ctx) // 묻는 동안 문서가 바뀌었을 수 있다
    }
    const r = plan.apply()
    return { status: 'done', result: r, summary: plan.done ? plan.done(r) : name, page: plan.page ? plan.page(r) : undefined }
  } catch (e) {
    if (e && e.aiTool) return fail(e.message)
    console.error(e)
    return fail('The tool failed: ' + ((e && e.message) || 'unknown error'))
  }
}
