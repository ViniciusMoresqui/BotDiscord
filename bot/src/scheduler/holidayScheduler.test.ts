import assert from 'node:assert/strict';
import test from 'node:test';

import type { Client, EmbedBuilder } from 'discord.js';

import {
    buildMonthEmbeds,
    buildReminderContent,
    buildWeekReminderContent,
    HolidaySchedulerService,
    runDailyPost,
    startHolidayScheduler,
    withRoleMention,
} from './holidayScheduler';

const silentLogger = { info: () => undefined, warn: () => undefined, error: () => undefined };

interface SentPayload {
    content?: string;
    embeds?: EmbedBuilder[];
}

function fakeClient(fetchChannel: () => Promise<unknown>): Client {
    return { channels: { fetch: fetchChannel } } as unknown as Client;
}

function fakeChannel(sent: SentPayload[], send?: (payload: SentPayload) => Promise<unknown>) {
    return {
        isDMBased: () => true,
        isTextBased: () => true,
        send: send ?? (async (payload: SentPayload) => void sent.push(payload)),
    };
}

test('runDailyPost envia os feriados do mês no primeiro dia', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-01',
        getCurrentMonthHolidays: async () => [
            { date: '2026-09-07', name: 'Independência do Brasil' },
        ],
        getUpcoming: async () => null,
    };

    await runDailyPost(client, '123', service, false, null, silentLogger);

    assert.equal(sent.length, 1);
    const embed = sent[0]?.embeds?.[0];
    assert.ok(embed);
    assert.match(embed.data.title ?? '', /Setembro de 2026/);
    assert.match(embed.data.description ?? '', /07\/09\/2026/);
});

test('runDailyPost não envia nada fora do primeiro dia sem véspera', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-05',
        getCurrentMonthHolidays: async () => [],
        getUpcoming: async () => ({ holiday: { date: '2026-10-12', name: 'Nossa Senhora Aparecida' }, daysUntil: 37 }),
    };

    await runDailyPost(client, '123', service, true, null, silentLogger);

    assert.equal(sent.length, 0);
});

test('runDailyPost envia lembrete na véspera do feriado', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-06',
        getCurrentMonthHolidays: async () => [],
        getUpcoming: async () => ({ holiday: { date: '2026-09-07', name: 'Independência do Brasil' }, daysUntil: 1 }),
    };

    await runDailyPost(client, '123', service, true, null, silentLogger);

    assert.equal(sent.length, 1);
    assert.match(sent[0]?.content ?? '', /Lembrete/);
    assert.match(sent[0]?.content ?? '', /07\/09\/2026/);
});

test('runDailyPost envia aviso de 1 semana antes do feriado', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-08-31',
        getCurrentMonthHolidays: async () => [],
        getUpcoming: async () => ({ holiday: { date: '2026-09-07', name: 'Independência do Brasil' }, daysUntil: 7 }),
    };

    await runDailyPost(client, '123', service, true, null, silentLogger);

    assert.equal(sent.length, 1);
    assert.match(sent[0]?.content ?? '', /1 semana/);
    assert.match(sent[0]?.content ?? '', /07\/09\/2026/);
});

test('runDailyPost respeita o desligamento dos lembretes', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-06',
        getCurrentMonthHolidays: async () => [],
        getUpcoming: async () => ({ holiday: { date: '2026-09-07', name: 'Independência do Brasil' }, daysUntil: 1 }),
    };

    await runDailyPost(client, '123', service, false, null, silentLogger);

    assert.equal(sent.length, 0);
});

test('runDailyPost não lança erro quando o canal não existe', async () => {
    const client = fakeClient(async () => {
        throw new Error('Unknown Channel');
    });
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-01',
        getCurrentMonthHolidays: async () => [],
        getUpcoming: async () => null,
    };

    await assert.doesNotReject(runDailyPost(client, 'inexistente', service, true, null, silentLogger));
});

test('runDailyPost não derruba o processo quando o envio falha', async () => {
    const client = fakeClient(async () => fakeChannel([], async () => {
        throw new Error('Missing Permissions');
    }));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-01',
        getCurrentMonthHolidays: async () => [{ date: '2026-09-07', name: 'Independência do Brasil' }],
        getUpcoming: async () => null,
    };

    await assert.doesNotReject(runDailyPost(client, '123', service, true, null, silentLogger));
});

test('runDailyPost menciona o cargo na postagem mensal quando configurado', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-01',
        getCurrentMonthHolidays: async () => [
            { date: '2026-09-07', name: 'Independência do Brasil' },
        ],
        getUpcoming: async () => null,
    };

    await runDailyPost(client, '123', service, false, '999888777', silentLogger);

    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.content, '<@&999888777>');
    assert.ok(sent[0]?.embeds?.[0]);
});

test('runDailyPost menciona o cargo no lembrete de véspera', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-09-06',
        getCurrentMonthHolidays: async () => [],
        getUpcoming: async () => ({
            holiday: { date: '2026-09-07', name: 'Independência do Brasil' },
            daysUntil: 1,
        }),
    };

    await runDailyPost(client, '123', service, true, '999888777', silentLogger);

    assert.equal(sent.length, 1);
    assert.match(sent[0]?.content ?? '', /^<@&999888777> /);
    assert.match(sent[0]?.content ?? '', /Lembrete/);
});

test('runDailyPost menciona o cargo no aviso de 1 semana', async () => {
    const sent: SentPayload[] = [];
    const client = fakeClient(async () => fakeChannel(sent));
    const service: HolidaySchedulerService = {
        getToday: () => '2026-08-31',
        getCurrentMonthHolidays: async () => [],
        getUpcoming: async () => ({
            holiday: { date: '2026-09-07', name: 'Independência do Brasil' },
            daysUntil: 7,
        }),
    };

    await runDailyPost(client, '123', service, true, '999888777', silentLogger);

    assert.equal(sent.length, 1);
    assert.match(sent[0]?.content ?? '', /^<@&999888777> /);
    assert.match(sent[0]?.content ?? '', /1 semana/);
});

test('withRoleMention só adiciona a menção quando há cargo', () => {
    assert.equal(withRoleMention('conteúdo', '123'), '<@&123> conteúdo');
    assert.equal(withRoleMention('conteúdo', null), 'conteúdo');
    assert.equal(withRoleMention('conteúdo'), 'conteúdo');
});

test('buildMonthEmbeds informa quando o mês não tem feriados', () => {
    const [embed] = buildMonthEmbeds(2026, 9, []);

    assert.ok(embed);
    assert.match(embed.data.description ?? '', /Não há feriados nacionais neste mês/);
});

test('buildReminderContent destaca o feriado de amanhã', () => {
    const content = buildReminderContent({ date: '2026-12-25', name: 'Natal' });

    assert.match(content, /amanhã/);
    assert.match(content, /Natal/);
    assert.match(content, /25\/12\/2026/);
});

test('buildWeekReminderContent destaca o feriado de uma semana', () => {
    const content = buildWeekReminderContent({ date: '2026-12-25', name: 'Natal' });

    assert.match(content, /1 semana/);
    assert.match(content, /Natal/);
    assert.match(content, /25\/12\/2026/);
});

test('startHolidayScheduler retorna null sem canal configurado', () => {
    const previous = process.env.HOLIDAY_CHANNEL_ID;
    delete process.env.HOLIDAY_CHANNEL_ID;

    try {
        const job = startHolidayScheduler(fakeClient(async () => null), { logger: silentLogger });
        assert.equal(job, null);
    } finally {
        if (previous !== undefined) {
            process.env.HOLIDAY_CHANNEL_ID = previous;
        }
    }
});

test('startHolidayScheduler agenda a rotina e pode ser encerrado', () => {
    const job = startHolidayScheduler(fakeClient(async () => null), {
        channelId: '123',
        schedule: '0 8 * * *',
        logger: silentLogger,
    });

    try {
        assert.ok(job);
        assert.ok(job.nextRun() instanceof Date);
    } finally {
        job?.stop();
    }
});
