import { ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from 'discord.js';

import { holidayService } from '../services/holidayService';
import type { Holiday } from '../services/holidayService';
import { chunkLines, formatHolidayLine } from '../services/holidayMessages';

const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });

function monthLabel(year: number, month: number): string {
    const label = monthFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
    return label.charAt(0).toUpperCase() + label.slice(1);
}

export const data = new SlashCommandBuilder()
    .setName('feriados')
    .setDescription('Mostra os feriados nacionais do ano, com destaque para o mês atual.');

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply();

    try {
        const today = holidayService.getToday();
        const year = Number(today.slice(0, 4));
        const month = Number(today.slice(5, 7));

        const holidays = await holidayService.getHolidays(year);
        const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

        const monthHolidays = holidays.filter((holiday) => holiday.date.startsWith(monthPrefix));
        const otherHolidays = holidays.filter((holiday) => !holiday.date.startsWith(monthPrefix));

        const monthDescription =
            monthHolidays.length > 0
                ? `**Feriados de ${monthLabel(year, month)}** ✨\n${monthHolidays.map(formatHolidayLine).join('\n')}`
                : `**Feriados de ${monthLabel(year, month)}**\nNão há feriados nacionais neste mês.`;

        const embeds: EmbedBuilder[] = [
            new EmbedBuilder()
                .setTitle(`📅 Feriados Nacionais de ${year}`)
                .setColor(0x2ecc71)
                .setDescription(monthDescription),
        ];

        if (otherHolidays.length > 0) {
            const groups = new Map<number, Holiday[]>();

            for (const holiday of otherHolidays) {
                const holidayMonth = Number(holiday.date.slice(5, 7));
                const group = groups.get(holidayMonth);

                if (group) {
                    group.push(holiday);
                } else {
                    groups.set(holidayMonth, [holiday]);
                }
            }

            let current = new EmbedBuilder().setColor(0x3498db).setTitle(`📆 Demais feriados de ${year}`);
            let fieldCount = 0;

            for (const [holidayMonth, list] of [...groups.entries()].sort(([a], [b]) => a - b)) {
                for (const chunk of chunkLines(list.map(formatHolidayLine), 1000)) {
                    if (fieldCount === 25) {
                        embeds.push(current);
                        current = new EmbedBuilder()
                            .setColor(0x3498db)
                            .setTitle(`📆 Demais feriados de ${year} (cont.)`);
                        fieldCount = 0;
                    }

                    current.addFields({ name: monthLabel(year, holidayMonth), value: chunk, inline: false });
                    fieldCount += 1;
                }
            }

            if (fieldCount > 0) {
                embeds.push(current);
            }
        }

        const [first, ...rest] = embeds;
        await interaction.editReply({ embeds: [first] });

        for (let index = 0; index < rest.length; index += 10) {
            await interaction.followUp({ embeds: rest.slice(index, index + 10) });
        }
    } catch (error) {
        console.error('[feriados] Erro ao montar a lista de feriados:', error);
        await interaction.editReply('❌ Ocorreu um erro ao buscar os feriados. Tente novamente em instantes.');
    }
}
