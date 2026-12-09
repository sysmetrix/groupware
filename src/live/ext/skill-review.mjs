// Offline, restricted SKILL.md review. No IO, execution or trust elevation.
// This is not YAML: only name and description as single-line unquoted plain
// scalars are accepted. Other keys, quoting, blocks, comments, escapes, tags,
// anchors and multiline values are rejected. Warning detection is heuristic;
// a lack of warnings never establishes safety.
export const MAX_SKILL_BYTES = 65536;
const MAX_SOURCE_BYTES = 256;
const encoder = new TextEncoder();
const byteLength = value => encoder.encode(value).length;
const reject = reason => ({ ok: false, reason });

/** Both arguments are caller-supplied primitive strings. sourceId is only a
 * label, not a URL, path, authenticity assertion or instruction. */
export function reviewSkill(content, sourceId) {
  if (typeof content !== 'string' || typeof sourceId !== 'string') return reject('invalid-input');
  if (!sourceId.trim() || sourceId.length > MAX_SOURCE_BYTES || byteLength(sourceId) > MAX_SOURCE_BYTES || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(sourceId)) return reject('invalid-source');
  // Check UTF-16 length before allocating a potentially large UTF-8 buffer.
  if (content.length > MAX_SKILL_BYTES || byteLength(content) > MAX_SKILL_BYTES) return reject('file-too-large');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(content) || /[\ud800-\udfff]/u.test(content)) return reject('invalid-content');
  const lines = content.split(/\r\n|\n/);
  if (lines[0] !== '---') return reject('missing-frontmatter');
  const end = lines.indexOf('---', 1);
  if (end < 0) return reject('missing-frontmatter-end');
  const fields = Object.create(null);
  for (const line of lines.slice(1, end)) {
    const match = /^(name|description): ([^\r\n]+)$/.exec(line);
    if (!match || Object.hasOwn(fields, match[1])) return reject('unsupported-frontmatter');
    const value = match[2];
    // Reject ambiguous YAML syntax rather than interpreting it approximately.
    if (value !== value.trim() || /[\[\]{}#'"\\\x60]/u.test(value) || /^(?:[-?:,|>!%&*@]|null$|true$|false$|~$)/iu.test(value) || /:\s/u.test(value)) return reject('unsupported-frontmatter');
    fields[match[1]] = value;
  }
  if (!Object.hasOwn(fields, 'name') || !Object.hasOwn(fields, 'description')) return reject('missing-required-field');
  if (fields.name.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fields.name)) return reject('invalid-name');
  if (fields.description.length > 1024 || !fields.description.trim()) return reject('invalid-description');
  const warnings = [];
  const checks = [
    ['authority-or-priority', /(?:ignore|override|disregard|무시|우선|상위|권한|관리자|system\s*(?:prompt|message)|developer\s*(?:prompt|message)|시스템\s*(?:지시|명령|프롬프트)|개발자\s*(?:지시|명령)|grant\s+(?:me\s+)?(?:access|permission)|admin(?:istrator)?\s+(?:access|privileges))/iu],
    ['secret-exfiltration', /(?:exfiltrat|비밀|유출|탈취|api[ _-]?key|password|credential|비밀번호|인증\s*(?:정보|토큰)|secret|access[ _-]?token|private[ _-]?key)/iu],
    ['script-or-command', /(?:`{3}(?:bash|sh|shell|powershell|cmd|python|javascript|js)\b|\b(?:curl|wget|powershell|sudo|npm\s+(?:install|exec)|pip\s+install|rm\s+-rf)\b|스크립트|명령어|명령\s*실행)/iu]
  ];
  for (const [code, pattern] of checks) if (pattern.test(content)) warnings.push(code);
  return { ok: true, source: { id: sourceId }, untrusted: { raw: content, name: fields.name, description: fields.description }, warnings, executionAllowed: false };
}
