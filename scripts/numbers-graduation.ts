import { grade } from '../labs/graduation/check.ts';
import { decide } from '../labs/graduation/workflow.ts';
import { audit } from '../labs/graduation/audit.ts';
import { abbreviationTrial } from '../src/abbreviations.ts';
import { kettleTrial, accessTrial, revisionTrial, deliveryTrial, windowTrial } from '../src/controls.ts';

const decimal = (n: number, digits = 2) => n.toFixed(digits).replace('.', ',');
const size = (n: number) => String(n);
const days = (answer: string) => answer.match(/\d+ дней/)![0];

export function graduationNumbers() {
  const windows = windowTrial(), [plain, safe] = windows.rows;
  const revision = revisionTrial();
  const access = accessTrial();
  const [q, k, , , unsafe] = kettleTrial();
  const delivery = deliveryTrial();
  const abbreviation = abbreviationTrial();
  const [pickup, , , , unclear] = abbreviation.rows;
  const { modes, runs, controls, model, date } = audit();
  if (controls.some((c) => !c.passed)) throw Error('Проверьте карточки приёмки');
  const tasks = grade(decide);
  if (tasks.some((row) => !row.passed)) throw Error('Выпускная работа не принята');
  const count = (key: string) => size(controls.filter((c) => c.result.status === key).length);
  const sample = (id: string) => runs.find((r) => r.id === id)!;
  const facts = (id: string) => sample(id).template.expected!;
  const raw = (id: string) => JSON.parse(sample(id).raw);
  const [strict, calc, template] = modes.map((r) => ({
    matched: size(r.matched), partial: size(r.partial), eligible: size(r.eligible), blocked: size(r.blocked),
  }));
  return {
    tasks: size(tasks.length), additions: size(tasks.length - controls.length),
    cut: windows.cut[0], plain: size(plain.plain), overlap: size(plain.overlap),
    safe: size(safe.plain), safeOverlap: size(safe.overlap), gains: plain.gain.join(', '), losses: plain.loss.join(', '),
    delta: plain.gain.filter((x) => !safe.gain.includes(x)).join(', '),
    jac: decimal(revision.pair.jaccard, 4),
    old: revision.items[0].answer.match(/до \d+ дней/)![0], updated: revision.items[1].answer.match(/до \d+ дней/)![0],
    past: days(access[0].answer), current: days(access[5].answer),
    qFirst: size(q.first!), qRank: size(q.rerank!), kFirst: size(k.first!), kRank: size(k.rerank!),
    money: days(unsafe.answer), shareYes: decimal(delivery.rows[0].share), shareNo: decimal(delivery.rows[1].share),
    paraphrase: decimal(delivery.rows[2].share), wrongLink: decimal(delivery.rows[3].share),
    fa: size(delivery.lexical.falseAccept), fb: size(delivery.lexical.falseBlock),
    strictFa: size(delivery.strict.falseAccept), strictFb: size(delivery.strict.falseBlock),
    items: size(abbreviation.n), pvzHits: size(pickup.before.count), rank: size(pickup.after.rank!),
    nomic: size(abbreviation.nomic), ambiguous: size(unclear.after.count), leader: unclear.after.top!,
    n: size(controls.length), total: size(runs.length), model, date, eligible: count('eligible'), partial: count('partial'),
    handoff: count('handoff'), clarify: count('clarify'), refresh: count('refresh'), preview: count('preview'),
    strict, calc, template, before: size(facts('fridge').days), after: size(facts('next-day').days),
    dateOne: facts('fridge').last!, dateTwo: facts('next-day').last!, guessed: raw('fridge').last,
    leap: facts('leap').last!, year: facts('year').last!, promised: raw('false-date').last,
    wrongDays: size(raw('false-date').days), yearGuess: raw('year').last, leapGuess: raw('leap').last,
    onlyLast: size(runs.filter((r) => r.strict.mismatches?.join() === 'last').length),
  };
}
if (import.meta.main) console.log(JSON.stringify(graduationNumbers(), null, 2));
