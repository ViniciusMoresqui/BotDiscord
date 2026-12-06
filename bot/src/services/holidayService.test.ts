import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
    Holiday,
    HolidayService,
    daysBetween,
    todayInSaoPaulo,
    toDateInTimeZone,
} from './holidayService';

const silentLogger = { warn: () => undefined, error: () => undefined };

function makeTempCachePath(): { dir: string; file: string } {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holiday-test-'));
    return { dir, file: path.join(dir, 'cache.json') };
}

function fixedNow(iso: string): () => Date {
    return () => new Date(iso);
}

test('toDateInTimeZone respeita o fuso de Brasília (UTC-3)', () => {
    // 02:00 UTC ainda é o dia anterior às 23:00 em São Paulo.
    assert.equal(toDateInTimeZone(new Date('2026-12-25T02:00:00.000Z')), '2026-12-24');
    // 03:00 UTC já é meia-noite do dia 25 em São Paulo.
    assert.equal(toDateInTimeZone(new Date('2026-12-25T03:00:00.000Z')), '2026-12-25');
});

test('todayInSaoPaulo usa o relógio injetado', () => {
    assert.equal(todayInSaoPaulo(new Date('2026-01-01T04:30:00.000Z')), '2026-01-01');
    assert.equal(todayInSaoPaulo(new Date('2026-01-01T01:30:00.000Z')), '2025-12-31');
});

test('daysBetween conta dias calendário sem desvio de horário', () => {
    assert.equal(daysBetween('2026-12-24', '2026-12-25'), 1);
    assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
    assert.equal(daysBetween('2026-03-01', '2026-03-31'), 30);
    assert.equal(daysBetween('2026-05-05', '2026-05-05'), 0);
});

test('getHolidays usa cache em memória e não refaz a chamada', async () => {
    const { dir, file } = makeTempCachePath();
    let calls = 0;
    const holidays: Holiday[] = [
        { date: '2026-01-01', name: 'Confraternização Universal' },
        { date: '2026-12-25', name: 'Natal' },
    ];

    const service = new HolidayService({
        cacheFilePath: file,
        logger: silentLogger,
        fetcher: async () => {
            calls += 1;
            return holidays;
        },
    });

    const first = await service.getHolidays(2026);
    const second = await service.getHolidays(2026);

    assert.equal(calls, 1);
    assert.deepEqual(first, holidays);
    assert.deepEqual(second, holidays);

    fs.rmSync(dir, { recursive: true, force: true });
});

test('getHolidays cai para o cache em disco quando a API falha', async () => {
    const { dir, file } = makeTempCachePath();
    const cached: Holiday[] = [{ date: '2026-09-07', name: 'Independência do Brasil' }];
    fs.writeFileSync(file, JSON.stringify({ '2026': cached }), 'utf8');

    const service = new HolidayService({
        cacheFilePath: file,
        logger: silentLogger,
        fetcher: async () => {
            throw new Error('BrasilAPI indisponível');
        },
    });

    const holidays = await service.getHolidays(2026);
    assert.deepEqual(holidays, cached);

    fs.rmSync(dir, { recursive: true, force: true });
});

test('getUpcoming retorna o próximo feriado e os dias restantes', async () => {
    const { dir, file } = makeTempCachePath();
    const holidays: Holiday[] = [
        { date: '2026-03-01', name: 'Feriado passado' },
        { date: '2026-03-10', name: 'Feriado hoje' },
        { date: '2026-04-21', name: 'Tiradentes' },
    ];

    const service = new HolidayService({
        cacheFilePath: file,
        logger: silentLogger,
        now: fixedNow('2026-03-10T15:00:00.000Z'),
        fetcher: async () => holidays,
    });

    const upcoming = await service.getUpcoming();
    assert.ok(upcoming);
    assert.equal(upcoming?.holiday.name, 'Feriado hoje');
    assert.equal(upcoming?.daysUntil, 0);

    const later = await service.getUpcoming('2026-03-11');
    assert.equal(later?.holiday.name, 'Tiradentes');
    assert.equal(later?.daysUntil, 41);

    fs.rmSync(dir, { recursive: true, force: true });
});

test('getUpcoming faz a virada de ano buscando o ano seguinte', async () => {
    const { dir, file } = makeTempCachePath();
    const byYear: Record<number, Holiday[]> = {
        2026: [{ date: '2026-12-25', name: 'Natal' }],
        2027: [{ date: '2027-01-01', name: 'Confraternização Universal' }],
    };

    const service = new HolidayService({
        cacheFilePath: file,
        logger: silentLogger,
        fetcher: async (year) => byYear[year] ?? [],
    });

    const upcoming = await service.getUpcoming('2026-12-30');
    assert.equal(upcoming?.holiday.date, '2027-01-01');
    assert.equal(upcoming?.daysUntil, 2);

    fs.rmSync(dir, { recursive: true, force: true });
});

test('getMonthHolidays filtra apenas o mês solicitado', async () => {
    const { dir, file } = makeTempCachePath();
    const holidays: Holiday[] = [
        { date: '2026-04-03', name: 'Sexta-feira Santa' },
        { date: '2026-04-21', name: 'Tiradentes' },
        { date: '2026-05-01', name: 'Dia do Trabalho' },
    ];

    const service = new HolidayService({
        cacheFilePath: file,
        logger: silentLogger,
        fetcher: async () => holidays,
    });

    const april = await service.getMonthHolidays(2026, 4);
    assert.deepEqual(
        april.map((holiday) => holiday.name),
        ['Sexta-feira Santa', 'Tiradentes'],
    );

    fs.rmSync(dir, { recursive: true, force: true });
});
