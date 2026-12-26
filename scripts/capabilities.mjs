// 기능표 대조: npm run capabilities (빠진 것 보기), npm run capabilities -- --write (docs/engineering/capabilities.md 갱신)
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {capabilities, capabilitiesDoc} from './lib/capabilities.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), {tools, shared, problems} = await capabilities(root);
console.log(`비서 도구 ${tools.size}개, 밖에서 쓰는 것 ${shared.size}개, 고칠 것 ${problems.length}건`);
for (const p of problems) console.log('x ' + p);
if (process.argv.includes('--write') && !problems.length) { writeFileSync(path.join(root, 'docs/engineering/capabilities.md'), await capabilitiesDoc(root)); console.log('docs/engineering/capabilities.md 를 갱신했습니다.'); }
process.exitCode = problems.length ? 1 : 0;
