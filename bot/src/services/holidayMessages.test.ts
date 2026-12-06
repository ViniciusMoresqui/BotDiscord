import assert from 'node:assert/strict';
import test from 'node:test';

import {
    buildCountdownMessage,
    chunkLines,
    DEFAULT_CHUNK_LENGTH,
    formatDateBr,
    formatHolidayLine,
} from './holidayMessages';

test('formatDateBr converte ISO para o formato brasileiro', () => {
    assert.equal(formatDateBr('2026-12-25'), '25/12/2026');
    assert.equal(formatDateBr('2027-01-01'), '01/01/2027');
});

test('formatHolidayLine gera linha com data e nome', () => {
    assert.equal(
        formatHolidayLine({ date: '2026-09-07', name: 'Independência do Brasil' }),
        '**07/09/2026** — Independência do Brasil',
    );
});

test('chunkLines mantém cada bloco dentro do limite e preserva a ordem', () => {
    const lines = Array.from({ length: 100 }, (_, index) => `linha ${index}`);
    const chunks = chunkLines(lines, 50);

    assert.ok(chunks.length > 1);
    for (const chunk of chunks) {
        assert.ok(chunk.length <= 50);
    }

    assert.deepEqual(chunks.join('\n').split('\n'), lines);
});

test('chunkLines respeita o limite padrão', () => {
    const lines = Array.from({ length: 200 }, () => 'x'.repeat(100));
    const chunks = chunkLines(lines);

    for (const chunk of chunks) {
        assert.ok(chunk.length <= DEFAULT_CHUNK_LENGTH);
    }
});

test('chunkLines corta linhas individuais maiores que o limite', () => {
    const chunks = chunkLines(['a'.repeat(25)], 10);

    assert.deepEqual(chunks, ['aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaa']);
});

test('chunkLines retorna lista vazia para entrada vazia', () => {
    assert.deepEqual(chunkLines([]), []);
});

test('chunkLines rejeita limite inválido', () => {
    assert.throws(() => chunkLines(['x'], 0), /maior que zero/);
});

test('buildCountdownMessage comemora quando o feriado é hoje', () => {
    const message = buildCountdownMessage({
        holiday: { date: '2026-12-25', name: 'Natal' },
        daysUntil: 0,
    });

    assert.match(message, /Natal/);
    assert.match(message, /25\/12\/2026/);
    assert.match(message, /É HOJE/);
});

test('buildCountdownMessage avisa na véspera', () => {
    const message = buildCountdownMessage({
        holiday: { date: '2026-12-25', name: 'Natal' },
        daysUntil: 1,
    });

    assert.match(message, /Falta apenas 1 dia/);
});

test('buildCountdownMessage mostra a contagem para dias futuros', () => {
    const message = buildCountdownMessage({
        holiday: { date: '2027-01-01', name: 'Confraternização Universal' },
        daysUntil: 26,
    });

    assert.match(message, /Faltam \*\*26 dias\*\*/);
});
