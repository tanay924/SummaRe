import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { benchmarkManifestSchema, benchmarkRunSchema } from './schema.js';
import { scoreBenchmark } from './scoring.js';

const arguments_ = process.argv.slice(2);
if (arguments_[0] === '--') arguments_.shift();
const invocationDirectory = process.env.INIT_CWD ?? process.cwd();
const fromInvocation = (value: string | undefined, fallback: string) =>
  value ? resolve(invocationDirectory, value) : resolve(fallback);
const manifestPath = fromInvocation(arguments_[0], '../../benchmark/manifest.json');
const runArgument = arguments_[1];
if (!runArgument)
  throw new Error('Usage: benchmark:score -- <manifest.json> <run.json> [report.json]');
const runPath = fromInvocation(runArgument, runArgument);
const reportPath = fromInvocation(arguments_[2], '../../benchmark/reports/latest-score.json');
const manifest = benchmarkManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')));
const run = benchmarkRunSchema.parse(JSON.parse(await readFile(runPath, 'utf8')));
const report = scoreBenchmark(manifest, run);
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
process.stdout.write(`${JSON.stringify(report.summary, null, 2)}\nReport: ${reportPath}\n`);
