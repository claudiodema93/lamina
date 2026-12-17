// node --test: the changelog as the What's new dialog shows it
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { md2html, versions } from './news.ts'

test('versions split at their headings, newest first', () => {
  const v = versions('# Changelog\r\n\r\n## 0.4.0\r\n- **New** thing\r\n\r\n## 0.3.2\r\nfix\r\n')
  assert.deepEqual(v.map(x => x.v), ['0.4.0', '0.3.2'])
})

test('a CRLF list is a list, and nothing in the notes runs as markup', () => {
  const h = md2html('- **A** one\r\n- two <script>\r\n\r\n[x](javascript:void)')
  assert.equal(h, '<ul><li><b>A</b> one</li><li>two &lt;script&gt;</li></ul><p><a href="#" target="_blank" rel="noopener">x</a></p>')
})
