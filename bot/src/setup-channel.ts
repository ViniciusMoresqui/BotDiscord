import { REST, Routes } from 'discord.js';
import dotenv from 'dotenv';

import {
    buildHolidayChannelOverwrites,
    parseChannelSetupConfig,
} from './services/channelPermissions';

dotenv.config();

function formatSetupError(error: unknown): string {
    if (typeof error === 'object' && error !== null && 'status' in error) {
        const status = (error as { status?: number }).status;
        if (status === 403) {
            return 'Permissão insuficiente (HTTP 403). Garanta que o bot possua ManageChannels no canal #feriados.';
        }
        if (status === 404) {
            return 'Canal ou servidor não encontrado (HTTP 404). Verifique HOLIDAY_CHANNEL_ID e GUILD_ID.';
        }
        if (status === 401) {
            return 'Falha de autenticação na API do Discord (HTTP 401). Verifique DISCORD_TOKEN.';
        }
        return `Erro na API do Discord (HTTP ${status ?? 'desconhecido'}).`;
    }

    if (error instanceof Error) {
        return error.message;
    }

    return 'Erro desconhecido ao configurar permissões do canal.';
}

async function main(): Promise<void> {
    const config = parseChannelSetupConfig(process.env);
    const overwrites = buildHolidayChannelOverwrites(config.guildId, config.clientId);
    const rest = new REST().setToken(config.token);

    for (const overwrite of overwrites) {
        await rest.put(Routes.channelPermission(config.channelId, overwrite.targetId), {
            body: overwrite.body,
        });
    }

    console.log(`Permissões do canal ${config.channelId} configuradas com sucesso.`);
}

main().catch((error: unknown) => {
    console.error(`[setup-channel] ${formatSetupError(error)}`);
    process.exit(1);
});
