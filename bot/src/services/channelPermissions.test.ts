import assert from 'node:assert/strict';
import test from 'node:test';
import { OverwriteType, PermissionFlagsBits } from 'discord.js';

import {
    buildHolidayChannelOverwrites,
    parseChannelSetupConfig,
} from './channelPermissions';

test('parseChannelSetupConfig retorna configuração válida quando todas as variáveis existem', () => {
    const config = parseChannelSetupConfig({
        DISCORD_TOKEN: ' token-fake ',
        CLIENT_ID: '111',
        GUILD_ID: '222',
        HOLIDAY_CHANNEL_ID: '333',
    });

    assert.deepEqual(config, {
        token: 'token-fake',
        clientId: '111',
        guildId: '222',
        channelId: '333',
    });
});

test('parseChannelSetupConfig falha listando variáveis ausentes sem expor valores', () => {
    assert.throws(
        () =>
            parseChannelSetupConfig({
                DISCORD_TOKEN: 'segredo-nao-deve-aparecer',
                CLIENT_ID: '   ',
            }),
        (error: unknown) => {
            assert.ok(error instanceof Error);
            assert.match(error.message, /CLIENT_ID, GUILD_ID, HOLIDAY_CHANNEL_ID/);
            assert.doesNotMatch(error.message, /segredo-nao-deve-aparecer/);
            return true;
        },
    );
});

test('buildHolidayChannelOverwrites configura @everyone e bot corretamente', () => {
    const overwrites = buildHolidayChannelOverwrites('guild-1', 'bot-1');
    assert.equal(overwrites.length, 2);

    const [everyone, bot] = overwrites;

    assert.equal(everyone.targetId, 'guild-1');
    assert.equal(everyone.body.type, OverwriteType.Role);

    const everyoneAllow = BigInt(everyone.body.allow);
    const everyoneDeny = BigInt(everyone.body.deny);

    assert.ok((everyoneAllow & PermissionFlagsBits.ViewChannel) !== 0n);
    assert.ok((everyoneAllow & PermissionFlagsBits.ReadMessageHistory) !== 0n);
    assert.ok((everyoneAllow & PermissionFlagsBits.UseApplicationCommands) !== 0n);

    assert.ok((everyoneDeny & PermissionFlagsBits.SendMessages) !== 0n);
    assert.ok((everyoneDeny & PermissionFlagsBits.SendMessagesInThreads) !== 0n);
    assert.ok((everyoneDeny & PermissionFlagsBits.CreatePublicThreads) !== 0n);
    assert.ok((everyoneDeny & PermissionFlagsBits.CreatePrivateThreads) !== 0n);

    assert.equal(bot.targetId, 'bot-1');
    assert.equal(bot.body.type, OverwriteType.Member);
    assert.equal(bot.body.deny, '0');

    const botAllow = BigInt(bot.body.allow);
    assert.ok((botAllow & PermissionFlagsBits.ViewChannel) !== 0n);
    assert.ok((botAllow & PermissionFlagsBits.SendMessages) !== 0n);
    assert.ok((botAllow & PermissionFlagsBits.EmbedLinks) !== 0n);
    assert.ok((botAllow & PermissionFlagsBits.ReadMessageHistory) !== 0n);
    assert.ok((botAllow & PermissionFlagsBits.MentionEveryone) !== 0n);
});
