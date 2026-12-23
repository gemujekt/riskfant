// Guide "set up and use the MCP server": what the server does, how an AI tool is connected to it, how
// proposals are drafted, opened and adopted. The content follows open-core/docs/mcp.de.md and mcp.md
// (sections 1 to 3 and build_proposal_file); the texts are in src/i18n/ui-v2-vorschlaege.js.
//
// Nothing is loaded and no address is opened: the configuration entries and the sample task are text
// to copy. They are shown as plain text nodes, exactly as they are copied, in the font of the
// application.
import { h, icon } from '../../lib/dom.js';
import { dialog, toast } from '../../shell/services.js';
import { t } from '../../lib/rkf.js';

/**
 * The single-file MCP server of the release package: file name,
 * version, SHA-256 and size, set at build time from the same sources as the packaged file
 * (scripts/vite-plugins/ui-theme.mjs, open-core/scripts/bundle-mcp.mjs). null outside such a build.
 */
export function mcpServerRelease() {
  const info = typeof __RISKFANT_MCP_SERVER__ === 'undefined' ? null : __RISKFANT_MCP_SERVER__;
  return info && /^[0-9a-f]{64}$/.test(info.sha256 || '') && info.fileName ? info : null;
}

const entry = (key, path) =>
  `{\n  "${key}": {\n    "riskfant": {\n      "type": "stdio",\n      "command": "node",\n      "args": ["${path}"]\n    }\n  }\n}`;
/** Texts to copy, as in the documentation. */
export function guideSnippets() {
  const server = mcpServerRelease();
  const path = server
    ? t('v2.ai.guide.pathFile', { file: server.fileName })
    : t('v2.ai.guide.path');
  const file = server?.fileName || 'riskfant-mcp.mjs';
  return {
    mcpJson: entry('mcpServers', path),
    servers: entry('servers', path),
    verify: `shasum -a 256 ${file}\ncertutil -hashfile ${file} SHA256`,
    task: t('v2.ai.guide.s3.task'),
  };
}

/** File, source, version and SHA-256 of the packaged server, as a definition list. */
function serverFacts(server) {
  const row = (label, value, mono = false) => [
    h('dt', {}, label),
    h('dd', mono ? { class: 'ai-code-text' } : {}, value),
  ];
  return h(
    'dl',
    { class: 'kv ai-kv', 'data-ai': 'guide-server' },
    row(t('v2.ai.guide.server.file'), server.fileName),
    row(t('v2.ai.guide.server.source'), t('v2.ai.guide.server.sourceText')),
    row(t('v2.ai.guide.server.version'), server.version),
    row(t('v2.ai.guide.server.sha'), server.sha256, true),
  );
}

const raw = (text) => document.createTextNode(text);

function copyText(text) {
  const failed = () => toast(t('v2.ai.guide.copyFailed'), { kind: 'warning', ms: 12000 });
  try {
    navigator.clipboard
      .writeText(text)
      .then(() => toast(t('v2.ai.guide.copied'), { kind: 'success' }), failed);
  } catch {
    failed();
  }
}

/** A block of text to copy: label, the text itself, a button that copies exactly that text. */
function copyBlock(id, label, text) {
  return h(
    'div',
    { class: 'ai-code', 'data-ai': `guide-block-${id}` },
    h(
      'div',
      { class: 'row ai-code-h' },
      h('span', { class: 'grow ai-code-label', id: `ai-code-${id}` }, label),
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          'data-ai': `guide-copy-${id}`,
          'aria-describedby': `ai-code-${id}`,
          onclick: () => copyText(text),
        },
        icon('doc', 14),
        t('v2.ai.guide.copy'),
      ),
    ),
    h(
      'pre',
      { class: 'ai-code-text', tabindex: '0', 'aria-labelledby': `ai-code-${id}` },
      raw(text),
    ),
  );
}

const step = (n, body) =>
  h(
    'section',
    { class: 'flow-step ai-guide-step', 'data-ai': `guide-step-${n}` },
    h('span', { class: 'flow-mark', 'aria-hidden': 'true' }),
    h('div', { class: 'stack-s ai-guide-body' }, h('h3', {}, t(`v2.ai.guide.s${n}.title`)), body),
  );
const p = (key, cls = null) => h('p', { class: cls }, t(key));
const list = (keys) =>
  h(
    'ul',
    { class: 'ai-guide-list' },
    keys.map((k) => h('li', {}, t(k))),
  );

/**
 * @param openProposals opens the dialog "Open AI proposals"; left out when the guide was opened from
 *   that dialog, where closing the guide leads back to it.
 */
export function aiMcpGuideDialog({ openProposals = null } = {}) {
  const snippets = guideSnippets();
  const server = mcpServerRelease();
  let dlg = null;
  const body = h(
    'div',
    { class: 'stack ai-guide', 'data-ai': 'guide' },
    h(
      'div',
      { class: 'flow-steps' },
      step(1, [
        p('v2.ai.guide.s1.text'),
        h(
          'div',
          { class: 'ai-guide-cols' },
          h(
            'div',
            { class: 'stack-s' },
            h('h4', {}, t('v2.ai.guide.s1.doesTitle')),
            list(['v2.ai.guide.s1.does1', 'v2.ai.guide.s1.does2', 'v2.ai.guide.s1.does3']),
          ),
          h(
            'div',
            { class: 'stack-s' },
            h('h4', {}, t('v2.ai.guide.s1.notTitle')),
            list(['v2.ai.guide.s1.not1', 'v2.ai.guide.s1.not2', 'v2.ai.guide.s1.not3']),
          ),
        ),
        p('v2.ai.guide.s1.rule', 'muted'),
      ]),
      step(2, [
        ...(server
          ? [
              p('v2.ai.guide.s2.requirement'),
              serverFacts(server),
              p('v2.ai.guide.s2.verify'),
              copyBlock('verify', t('v2.ai.guide.s2.verifyLabel'), snippets.verify),
            ]
          : [p('v2.ai.guide.s2.requirementSource')]),
        copyBlock('mcp-json', t('v2.ai.guide.s2.entryMcpServers'), snippets.mcpJson),
        copyBlock('servers', t('v2.ai.guide.s2.entryServers'), snippets.servers),
        p('v2.ai.guide.s2.where'),
        p('v2.ai.guide.s2.check', 'muted'),
      ]),
      step(3, [
        p('v2.ai.guide.s3.text'),
        h(
          'ol',
          { class: 'ai-guide-list' },
          [
            'v2.ai.guide.s3.flow1',
            'v2.ai.guide.s3.flow2',
            'v2.ai.guide.s3.flow3',
            'v2.ai.guide.s3.flow4',
          ].map((k) => h('li', {}, t(k))),
        ),
        copyBlock('task', t('v2.ai.guide.s3.taskLabel'), snippets.task),
        p('v2.ai.guide.s3.evidence', 'muted'),
      ]),
      step(4, [
        p('v2.ai.guide.s4.text'),
        openProposals
          ? h(
              'div',
              { class: 'row' },
              h(
                'button',
                {
                  class: 'btn pri',
                  type: 'button',
                  'data-ai': 'guide-open',
                  onclick: () => {
                    dlg?.close();
                    openProposals();
                  },
                },
                icon('upload', 14),
                t('v2.ai.menu'),
              ),
            )
          : p('v2.ai.guide.s4.back', 'muted'),
      ]),
      step(5, [
        list(['v2.ai.guide.s5.profile', 'v2.ai.guide.s5.single', 'v2.ai.guide.s5.batch']),
        p('v2.ai.guide.s5.rule', 'muted'),
      ]),
    ),
    p(server ? 'v2.ai.guide.more' : 'v2.ai.guide.moreSource', 'faint'),
  );
  dlg = dialog({
    title: t('v2.ai.guide.title'),
    sub: t('v2.ai.guide.sub'),
    wide: true,
    body,
    actions: [{ label: t('v2.shell.common.close') }],
  });
  return dlg;
}
