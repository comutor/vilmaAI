import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RealtimeTranscript } from './realtime-transcript';

test('late user transcription stays before the AI reply and completion is idempotent', () => {
  const order: string[] = [];
  const texts = new Map<string, string>();
  const ledger = new RealtimeTranscript(line => {
    if (!texts.has(line.id)) order.push(line.id);
    texts.set(line.id, line.text);
  });
  ledger.reserve('question', 'assistant');
  ledger.text('question', 'assistant', 'What did you build?', false);
  ledger.reserve('answer', 'user');
  ledger.pending.add('answer');
  ledger.text('reply', 'assistant', 'What was ', true);
  ledger.text('answer', 'user', 'I built ', true);
  ledger.text('reply', 'assistant', 'the outcome?', true);
  ledger.text('answer', 'user', 'I built an app.', false);
  ledger.text('answer', 'user', 'I built an app.', false);
  assert.deepEqual(order, ['question', 'answer', 'reply']);
  assert.equal(texts.get('answer'), 'I built an app.');
  assert.equal(texts.get('reply'), 'What was the outcome?');
});

test('interruption keeps displayed text but ignores late unplayed completion', () => {
  const ledger = new RealtimeTranscript(() => {});
  ledger.text('first', 'assistant', 'Tell me', true);
  ledger.interrupt();
  ledger.text('first', 'assistant', 'Tell me about your entire career.', false);
  ledger.text('second', 'assistant', "Let's clarify.", true);
  assert.equal(ledger.lines.get('first')?.text, 'Tell me');
  assert.equal(ledger.lines.get('second')?.text, "Let's clarify.");
});
