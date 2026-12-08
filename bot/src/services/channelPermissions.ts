import { OverwriteType, PermissionFlagsBits } from 'discord.js';

export interface ChannelSetupConfig {
    token: string;
    clientId: string;
    guildId: string;
    channelId: string;
}

export interface ChannelOverwritePayload {
    targetId: string;
    body: {
        allow: string;
        deny: string;
        type: OverwriteType;
    };
}

const REQUIRED_ENV_KEYS = [
    'DISCORD_TOKEN',
    'CLIENT_ID',
    'GUILD_ID',
    'HOLIDAY_CHANNEL_ID',
] as const;

export function parseChannelSetupConfig(env: NodeJS.ProcessEnv): ChannelSetupConfig {
    const missing = REQUIRED_ENV_KEYS.filter((key) => {
        const value = env[key];
        return typeof value !== 'string' || value.trim().length === 0;
    });

    if (missing.length > 0) {
        throw new Error(`Variáveis obrigatórias ausentes: ${missing.join(', ')}`);
    }

    return {
        token: env.DISCORD_TOKEN!.trim(),
        clientId: env.CLIENT_ID!.trim(),
        guildId: env.GUILD_ID!.trim(),
        channelId: env.HOLIDAY_CHANNEL_ID!.trim(),
    };
}

export function buildHolidayChannelOverwrites(
    guildId: string,
    clientId: string,
): ChannelOverwritePayload[] {
    const everyoneAllow =
        PermissionFlagsBits.ViewChannel |
        PermissionFlagsBits.ReadMessageHistory |
        PermissionFlagsBits.UseApplicationCommands;

    const everyoneDeny =
        PermissionFlagsBits.SendMessages |
        PermissionFlagsBits.SendMessagesInThreads |
        PermissionFlagsBits.CreatePublicThreads |
        PermissionFlagsBits.CreatePrivateThreads;

    const botAllow =
        PermissionFlagsBits.ViewChannel |
        PermissionFlagsBits.SendMessages |
        PermissionFlagsBits.EmbedLinks |
        PermissionFlagsBits.ReadMessageHistory |
        PermissionFlagsBits.MentionEveryone;

    return [
        {
            targetId: guildId,
            body: {
                allow: everyoneAllow.toString(),
                deny: everyoneDeny.toString(),
                type: OverwriteType.Role,
            },
        },
        {
            targetId: clientId,
            body: {
                allow: botAllow.toString(),
                deny: '0',
                type: OverwriteType.Member,
            },
        },
    ];
}
