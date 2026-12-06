import type { Holiday } from './holidayService';

/** Limite de caracteres do conteúdo de uma mensagem do Discord. */
export const DISCORD_CONTENT_LIMIT = 2000;

/** Margem de segurança usada ao dividir blocos de texto. */
export const DEFAULT_CHUNK_LENGTH = 1900;

export interface UpcomingHoliday {
    holiday: Holiday;
    daysUntil: number;
}

const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });

/** Retorna o nome do mês em português, com a primeira letra maiúscula. */
export function monthLabel(year: number, month: number): string {
    const label = monthFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
    return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Converte uma data ISO (YYYY-MM-DD) para o formato brasileiro (DD/MM/AAAA). */
export function formatDateBr(dateOnly: string): string {
    const [year, month, day] = dateOnly.split('-');
    return `${day}/${month}/${year}`;
}

/** Formata um feriado em uma linha de lista amigável. */
export function formatHolidayLine(holiday: Holiday): string {
    return `**${formatDateBr(holiday.date)}** — ${holiday.name}`;
}

/**
 * Divide linhas em blocos que respeitam `maxLength`, juntando-as com quebras
 * de linha. Linhas individuais maiores que o limite são cortadas em pedaços.
 */
export function chunkLines(lines: string[], maxLength: number = DEFAULT_CHUNK_LENGTH): string[] {
    if (maxLength <= 0) {
        throw new Error('maxLength deve ser maior que zero.');
    }

    const chunks: string[] = [];
    let current = '';

    const append = (line: string): void => {
        if (current.length === 0) {
            current = line;
        } else if (current.length + 1 + line.length <= maxLength) {
            current = `${current}\n${line}`;
        } else {
            chunks.push(current);
            current = line;
        }
    };

    for (const line of lines) {
        if (line.length <= maxLength) {
            append(line);
            continue;
        }

        if (current.length > 0) {
            chunks.push(current);
            current = '';
        }

        for (let index = 0; index < line.length; index += maxLength) {
            chunks.push(line.slice(index, index + maxLength));
        }
    }

    if (current.length > 0) {
        chunks.push(current);
    }

    return chunks;
}

/** Monta a mensagem de contagem regressiva para o próximo feriado. */
export function buildCountdownMessage({ holiday, daysUntil }: UpcomingHoliday): string {
    const cabecalho = `🗓️ O próximo feriado é **${holiday.name}** no dia **${formatDateBr(holiday.date)}**.\n`;

    if (daysUntil === 0) {
        return `${cabecalho}🎉 **É HOJE! Aproveite o feriado!** 🎊`;
    }

    if (daysUntil === 1) {
        return `${cabecalho}⏳ **Falta apenas 1 dia! Já estamos quase lá!** ✨`;
    }

    return `${cabecalho}⏳ Faltam **${daysUntil} dias** para chegarmos lá. Logo estaremos festejando! 🚀`;
}
