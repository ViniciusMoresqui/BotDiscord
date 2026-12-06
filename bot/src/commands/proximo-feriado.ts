import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';

import { holidayService } from '../services/holidayService';
import { buildCountdownMessage } from '../services/holidayMessages';

export const data = new SlashCommandBuilder()
    .setName('proximo-feriado')
    .setDescription('Mostra quanto tempo falta para o próximo feriado nacional.');

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply();

    try {
        const upcoming = await holidayService.getUpcoming();

        if (!upcoming) {
            await interaction.editReply(
                '❌ Não encontrei feriados nacionais próximos. Tente novamente mais tarde.',
            );
            return;
        }

        await interaction.editReply(buildCountdownMessage(upcoming));
    } catch (error) {
        console.error('[proximo-feriado] Erro ao calcular o próximo feriado:', error);
        await interaction.editReply('❌ Ocorreu um erro ao calcular o próximo feriado. Tente novamente em instantes.');
    }
}
