import { Cron } from 'croner';
import {
    Channel,
    Client,
    EmbedBuilder,
    Guild,
    GuildBasedChannel,
    PermissionFlagsBits,
    TextBasedChannel,
} from 'discord.js';

import { holidayService } from '../services/holidayService';
import type { Holiday } from '../services/holidayService';
import { chunkLines, formatDateBr, formatHolidayLine, monthLabel } from '../services/holidayMessages';

const DEFAULT_SCHEDULE = '0 8 * * *';
const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const EMBED_DESCRIPTION_MAX = 4000;
const MAX_EMBEDS_PER_MESSAGE = 10;

type Logger = Pick<Console, 'info' | 'warn' | 'error'>;

interface SendableChannel {
    send(payload: { content?: string; embeds?: EmbedBuilder[] }): Promise<unknown>;
}

export interface HolidaySchedulerService {
    getToday(): string;
    getCurrentMonthHolidays(): Promise<Holiday[]>;
    getUpcoming(): Promise<{ holiday: Holiday; daysUntil: number } | null>;
}

export interface HolidaySchedulerOptions {
    channelId?: string;
    roleId?: string;
    schedule?: string;
    timeZone?: string;
    service?: HolidaySchedulerService;
    remindersEnabled?: boolean;
    logger?: Logger;
}

function describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/** Monta os embeds com os feriados de um mês, respeitando os limites do Discord. */
export function buildMonthEmbeds(year: number, month: number, holidays: Holiday[]): EmbedBuilder[] {
    const baseTitle = `📅 Feriados de ${monthLabel(year, month)} de ${year}`;
    const lines =
        holidays.length > 0
            ? holidays.map(formatHolidayLine)
            : ['Não há feriados nacionais neste mês.'];

    return chunkLines(lines, EMBED_DESCRIPTION_MAX).map((chunk, index) =>
        new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle(index === 0 ? baseTitle : `${baseTitle} (cont.)`)
            .setDescription(chunk),
    );
}

/** Mensagem enviada na véspera de um feriado. */
export function buildReminderContent(holiday: Holiday): string {
    return `⏰ **Lembrete:** amanhã é feriado — **${holiday.name}** (${formatDateBr(holiday.date)}). Já está quase chegando! ✨`;
}

/** Mensagem enviada uma semana antes de um feriado. */
export function buildWeekReminderContent(holiday: Holiday): string {
    return `🗓️ **Falta 1 semana:** o feriado **${holiday.name}** é no dia **${formatDateBr(holiday.date)}**. Já pode se organizar! ✨`;
}

/** Prefixa a mensagem com a menção ao cargo de avisos, quando configurado. */
export function withRoleMention(content: string, roleId?: string | null): string {
    return roleId ? `<@&${roleId}> ${content}` : content;
}

async function fetchChannel(client: Client, channelId: string, logger: Logger): Promise<Channel | null> {
    try {
        return await client.channels.fetch(channelId);
    } catch (error) {
        logger.warn(`[scheduler] Canal ${channelId} indisponível: ${describeError(error)}`);
        return null;
    }
}

async function canPost(channel: Channel, logger: Logger): Promise<boolean> {
    if (channel.isDMBased()) {
        return true;
    }

    if (!channel.isTextBased()) {
        return false;
    }

    const guildChannel = channel as GuildBasedChannel & TextBasedChannel;
    const guild: Guild | null = 'guild' in guildChannel ? guildChannel.guild : null;

    if (!guild) {
        return true;
    }

    try {
        const me = guild.members.me ?? (await guild.members.fetchMe());
        const permissions = guildChannel.permissionsFor(me);

        return Boolean(
            permissions?.has(PermissionFlagsBits.ViewChannel) &&
                permissions.has(PermissionFlagsBits.SendMessages) &&
                permissions.has(PermissionFlagsBits.EmbedLinks),
        );
    } catch (error) {
        logger.warn(`[scheduler] Não foi possível verificar permissões do canal: ${describeError(error)}`);
        return false;
    }
}

async function sendEmbeds(
    channel: SendableChannel,
    embeds: EmbedBuilder[],
    content?: string,
): Promise<void> {
    for (let index = 0; index < embeds.length; index += MAX_EMBEDS_PER_MESSAGE) {
        await channel.send({
            content: index === 0 ? content : undefined,
            embeds: embeds.slice(index, index + MAX_EMBEDS_PER_MESSAGE),
        });
    }
}

/**
 * Executa a rotina diária: no primeiro dia do mês envia os feriados do mês,
 * uma semana antes e na véspera de um feriado envia lembretes (quando habilitado).
 * Erros de canal/permissão/envio são registrados e não derrubam o processo.
 */
export async function runDailyPost(
    client: Client,
    channelId: string,
    service: HolidaySchedulerService,
    remindersEnabled: boolean,
    roleId: string | null = null,
    logger: Logger = console,
): Promise<void> {
    const channel = await fetchChannel(client, channelId, logger);
    if (!channel) {
        return;
    }

    if (!channel.isTextBased()) {
        logger.warn(`[scheduler] O canal ${channelId} não aceita mensagens de texto.`);
        return;
    }

    if (!(await canPost(channel, logger))) {
        logger.warn(`[scheduler] Sem permissão para publicar no canal ${channelId}.`);
        return;
    }

    const textChannel = channel as unknown as SendableChannel;
    const today = service.getToday();
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    const day = Number(today.slice(8, 10));

    if (day === 1) {
        try {
            const holidays = await service.getCurrentMonthHolidays();
            await sendEmbeds(
                textChannel,
                buildMonthEmbeds(year, month, holidays),
                roleId ? `<@&${roleId}>` : undefined,
            );
            logger.info(`[scheduler] Feriados de ${monthLabel(year, month)} enviados (${holidays.length}).`);
        } catch (error) {
            logger.error(`[scheduler] Falha ao enviar os feriados do mês: ${describeError(error)}`);
        }
    }

    if (remindersEnabled) {
        try {
            const upcoming = await service.getUpcoming();

            if (upcoming && upcoming.daysUntil === 7) {
                await textChannel.send({
                    content: withRoleMention(buildWeekReminderContent(upcoming.holiday), roleId),
                });
                logger.info(`[scheduler] Aviso de 1 semana enviado: ${upcoming.holiday.name}.`);
            }

            if (upcoming && upcoming.daysUntil === 1) {
                await textChannel.send({
                    content: withRoleMention(buildReminderContent(upcoming.holiday), roleId),
                });
                logger.info(`[scheduler] Lembrete de véspera enviado: ${upcoming.holiday.name}.`);
            }
        } catch (error) {
            logger.error(`[scheduler] Falha ao enviar o lembrete de véspera: ${describeError(error)}`);
        }
    }
}

/** Cria e inicia o agendador diário (fuso de Brasília). Retorna `null` se desabilitado. */
export function startHolidayScheduler(client: Client, options: HolidaySchedulerOptions = {}): Cron | null {
    const logger = options.logger ?? console;
    const channelId = options.channelId ?? process.env.HOLIDAY_CHANNEL_ID;

    if (!channelId) {
        logger.warn('[scheduler] HOLIDAY_CHANNEL_ID não configurado; postagens automáticas desativadas.');
        return null;
    }

    const schedule = options.schedule ?? process.env.CRON_SCHEDULE ?? DEFAULT_SCHEDULE;
    const timeZone = options.timeZone ?? DEFAULT_TIMEZONE;
    const service = options.service ?? holidayService;
    const remindersEnabled = options.remindersEnabled ?? process.env.HOLIDAY_REMINDER_ENABLED !== 'false';
    const roleId = options.roleId ?? process.env.HOLIDAY_ROLE_ID ?? null;

    const job = new Cron(schedule, { timezone: timeZone, protect: true }, async () => {
        try {
            await runDailyPost(client, channelId, service, remindersEnabled, roleId, logger);
        } catch (error) {
            logger.error(`[scheduler] Erro inesperado na postagem agendada: ${describeError(error)}`);
        }
    });

    const next = job.nextRun();
    logger.info(
        `[scheduler] Agendado "${schedule}" (${timeZone}). Próxima execução: ${next ? next.toISOString() : 'indisponível'}.`,
    );

    return job;
}
